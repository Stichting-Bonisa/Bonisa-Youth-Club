-- Webshop of the Bonisa Youth Club (jongerenzang.nl/winkel/): shirts,
-- notebooks and other products. Pick up or delivery by post.
-- Explanation in Dutch: docs/winkel.md
--
-- Same security model as tickets and gifts: Row Level Security on every table
-- without policies, and only the service role (the edge functions) may call
-- the functions below.
--
-- The products and prices live in Pages CMS (site/_data/winkel.json), not
-- here. The function winkel-bestelling calculates every line and the total
-- from the published list (/winkel/producten.json); this database checks
-- again that the lines add up to the total, and the webhook only accepts a
-- payment of exactly that total.

create type public.levering as enum ('afhalen', 'verzenden');

create table public.winkelbestellingen (
  id                   uuid primary key default gen_random_uuid(),
  -- Short number for office and the buyer, e.g. W-1001.
  nummer               bigint generated always as identity (start with 1001) unique,
  voornaam             text not null check (char_length(voornaam) between 1 and 100),
  achternaam           text not null check (char_length(achternaam) between 1 and 100),
  email                text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  telefoon             text check (char_length(telefoon) <= 30),
  levering             public.levering not null,
  -- Address only for delivery by post (Netherlands).
  straat               text check (char_length(straat) <= 120),
  huisnummer           text check (char_length(huisnummer) <= 20),
  postcode             text check (postcode ~ '^[1-9][0-9]{3} ?[A-Z]{2}$'),
  plaats               text check (char_length(plaats) <= 100),
  opmerking            text check (char_length(opmerking) <= 500),
  subtotaal_cent       integer not null check (subtotaal_cent between 1 and 500000),
  verzendkosten_cent   integer not null default 0 check (verzendkosten_cent between 0 and 5000),
  totaal_cent          integer not null check (totaal_cent between 1 and 505000),
  status               public.order_status not null default 'open',
  mollie_payment_id    text unique,
  -- Confirmation to the buyer, and the notice to the BYC (WINKEL_MAIL_NAAR).
  mail_verstuurd_op    timestamptz,
  mail_geclaimd_op     timestamptz,
  melding_verstuurd_op timestamptz,
  melding_geclaimd_op  timestamptz,
  -- Office: sent or picked up.
  afgehandeld_op       timestamptz,
  aangemaakt_op        timestamptz not null default now(),
  betaald_op           timestamptz,
  bijgewerkt_op        timestamptz not null default now(),
  check (totaal_cent = subtotaal_cent + verzendkosten_cent),
  check (levering = 'afhalen' or (straat is not null and huisnummer is not null and postcode is not null and plaats is not null))
);

comment on table public.winkelbestellingen is 'Bestellingen in de webwinkel van de BYC. Bevat persoonsgegevens (ook adressen): bewaartermijn volgens docs/beveiliging.md.';

create table public.winkelregels (
  id            bigint generated always as identity primary key,
  bestelling_id uuid not null references public.winkelbestellingen (id) on delete cascade,
  product_slug  text not null check (product_slug ~ '^[a-z0-9-]{1,60}$'),
  product_naam  text not null check (char_length(product_naam) between 1 and 120),
  maat          text check (char_length(maat) between 1 and 20),
  aantal        integer not null check (aantal between 1 and 20),
  prijs_cent    integer not null check (prijs_cent between 1 and 100000)
);

create index winkelbestellingen_status_idx on public.winkelbestellingen (status, aangemaakt_op);
create index winkelbestellingen_email_idx on public.winkelbestellingen (lower(email), aangemaakt_op);
create index winkelregels_bestelling_idx on public.winkelregels (bestelling_id);

alter table public.winkelbestellingen enable row level security;
alter table public.winkelregels       enable row level security;
revoke all on public.winkelbestellingen, public.winkelregels from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Create an order. p_regels: [{slug, naam, maat, aantal, prijs_cent}], as
-- calculated by the function from the published product list.
-- ---------------------------------------------------------------------------
create or replace function public.maak_winkelbestelling(
  p_gegevens            jsonb,
  p_regels              jsonb,
  p_verzendkosten_cent  integer
)
returns jsonb
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_email     text := lower(trim(p_gegevens->>'email'));
  v_levering  text := p_gegevens->>'levering';
  v_recent    integer;
  v_subtotaal bigint;
  v_aantal    integer;
  v_b         public.winkelbestellingen;
begin
  if v_levering is null or v_levering not in ('afhalen', 'verzenden') then
    raise exception 'ongeldige_levering';
  end if;
  if p_regels is null or jsonb_typeof(p_regels) <> 'array' or jsonb_array_length(p_regels) = 0 then
    raise exception 'lege_winkelmand';
  end if;
  if jsonb_array_length(p_regels) > 30 then
    raise exception 'te_veel_regels';
  end if;
  if exists (select 1 from jsonb_array_elements(p_regels) r
             where (r->>'aantal')::integer not between 1 and 20
                or (r->>'prijs_cent')::integer not between 1 and 100000) then
    raise exception 'ongeldig_aantal';
  end if;
  if v_levering = 'afhalen' and coalesce(p_verzendkosten_cent, 0) <> 0 then
    raise exception 'ongeldige_levering';
  end if;

  select sum((r->>'aantal')::integer * (r->>'prijs_cent')::integer), sum((r->>'aantal')::integer)
  into v_subtotaal, v_aantal
  from jsonb_array_elements(p_regels) r;
  if v_aantal > 50 then
    raise exception 'ongeldig_aantal';
  end if;

  -- Simple protection against floods: max 5 orders per e-mail address per hour.
  select count(*) into v_recent
  from public.winkelbestellingen
  where lower(email) = v_email and aangemaakt_op > now() - interval '1 hour';
  if v_recent >= 5 then
    raise exception 'te_veel_bestellingen';
  end if;

  insert into public.winkelbestellingen (
    voornaam, achternaam, email, telefoon, levering, straat, huisnummer, postcode, plaats, opmerking,
    subtotaal_cent, verzendkosten_cent, totaal_cent)
  values (
    trim(p_gegevens->>'voornaam'), trim(p_gegevens->>'achternaam'), v_email,
    nullif(trim(coalesce(p_gegevens->>'telefoon', '')), ''),
    v_levering::public.levering,
    case when v_levering = 'verzenden' then nullif(trim(coalesce(p_gegevens->>'straat', '')), '') end,
    case when v_levering = 'verzenden' then nullif(trim(coalesce(p_gegevens->>'huisnummer', '')), '') end,
    case when v_levering = 'verzenden' then nullif(upper(trim(coalesce(p_gegevens->>'postcode', ''))), '') end,
    case when v_levering = 'verzenden' then nullif(trim(coalesce(p_gegevens->>'plaats', '')), '') end,
    nullif(trim(coalesce(p_gegevens->>'opmerking', '')), ''),
    v_subtotaal, coalesce(p_verzendkosten_cent, 0), v_subtotaal + coalesce(p_verzendkosten_cent, 0))
  returning * into v_b;

  insert into public.winkelregels (bestelling_id, product_slug, product_naam, maat, aantal, prijs_cent)
  select v_b.id, r->>'slug', r->>'naam', nullif(r->>'maat', ''), (r->>'aantal')::integer, (r->>'prijs_cent')::integer
  from jsonb_array_elements(p_regels) r;

  return jsonb_build_object('bestelling_id', v_b.id, 'nummer', v_b.nummer, 'totaal_cent', v_b.totaal_cent);
end;
$$;

create or replace function public.koppel_winkel_betaling(p_bestelling_id uuid, p_payment_id text)
returns void
language sql
volatile
set search_path = ''
as $$
  update public.winkelbestellingen
  set mollie_payment_id = p_payment_id, bijgewerkt_op = now()
  where id = p_bestelling_id and mollie_payment_id is null;
$$;

-- If Mollie could not create the payment.
create or replace function public.winkel_niet_gestart(p_bestelling_id uuid)
returns void
language sql
volatile
set search_path = ''
as $$
  update public.winkelbestellingen
  set status = 'mislukt', bijgewerkt_op = now()
  where id = p_bestelling_id and status = 'open' and mollie_payment_id is null;
$$;

-- ---------------------------------------------------------------------------
-- Process the status that the edge function has fetched from Mollie itself.
-- Idempotent: Mollie may call the webhook several times.
-- ---------------------------------------------------------------------------
create or replace function public.verwerk_winkel_betaling(
  p_payment_id        text,
  p_mollie_status     text,
  p_bedrag_cent       integer,
  p_terugbetaald_cent integer default 0
)
returns jsonb
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_b     public.winkelbestellingen;
  v_nieuw public.order_status;
begin
  select * into v_b from public.winkelbestellingen where mollie_payment_id = p_payment_id for update;
  if not found then
    return jsonb_build_object('resultaat', 'onbekend');
  end if;

  if p_bedrag_cent is distinct from v_b.totaal_cent then
    raise exception 'bedrag_klopt_niet';
  end if;

  v_nieuw := case
    when p_mollie_status = 'paid' and coalesce(p_terugbetaald_cent, 0) >= v_b.totaal_cent then 'terugbetaald'
    when p_mollie_status = 'paid'                  then 'betaald'
    when p_mollie_status in ('canceled', 'failed') then 'mislukt'
    when p_mollie_status = 'expired'               then 'verlopen'
    else v_b.status
  end::public.order_status;

  -- A paid order never goes back to failed/expired.
  if v_b.status in ('betaald', 'terugbetaald') and v_nieuw in ('open', 'mislukt', 'verlopen') then
    v_nieuw := v_b.status;
  end if;

  if v_nieuw is distinct from v_b.status then
    update public.winkelbestellingen
    set status = v_nieuw,
        betaald_op = case when v_nieuw = 'betaald' then coalesce(betaald_op, now()) else betaald_op end,
        bijgewerkt_op = now()
    where id = v_b.id;
  end if;

  return jsonb_build_object(
    'resultaat', case when v_nieuw is distinct from v_b.status then 'bijgewerkt' else 'ongewijzigd' end,
    'status', v_nieuw,
    'bestelling_id', v_b.id
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Mails after payment: 'koper' (confirmation) and 'byc' (notice to the BYC).
-- Same claim pattern as the ticket mail: one at a time, retry after 5 minutes.
-- ---------------------------------------------------------------------------
create or replace function public.winkelmail_claim(p_bestelling_id uuid, p_soort text)
returns jsonb
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_b public.winkelbestellingen;
begin
  if p_soort = 'koper' then
    update public.winkelbestellingen
    set mail_geclaimd_op = now()
    where id = p_bestelling_id and status = 'betaald' and mail_verstuurd_op is null
      and (mail_geclaimd_op is null or mail_geclaimd_op < now() - interval '5 minutes')
    returning * into v_b;
  elsif p_soort = 'byc' then
    update public.winkelbestellingen
    set melding_geclaimd_op = now()
    where id = p_bestelling_id and status = 'betaald' and melding_verstuurd_op is null
      and (melding_geclaimd_op is null or melding_geclaimd_op < now() - interval '5 minutes')
    returning * into v_b;
  else
    raise exception 'onbekende_soort';
  end if;

  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'bestelling_id', v_b.id,
    'nummer', v_b.nummer,
    'voornaam', v_b.voornaam,
    'achternaam', v_b.achternaam,
    'email', v_b.email,
    'telefoon', v_b.telefoon,
    'levering', v_b.levering,
    'straat', v_b.straat,
    'huisnummer', v_b.huisnummer,
    'postcode', v_b.postcode,
    'plaats', v_b.plaats,
    'opmerking', v_b.opmerking,
    'subtotaal_cent', v_b.subtotaal_cent,
    'verzendkosten_cent', v_b.verzendkosten_cent,
    'totaal_cent', v_b.totaal_cent,
    'regels', (select coalesce(jsonb_agg(jsonb_build_object(
                 'naam', r.product_naam, 'maat', r.maat, 'aantal', r.aantal, 'prijs_cent', r.prijs_cent) order by r.id), '[]'::jsonb)
               from public.winkelregels r where r.bestelling_id = v_b.id)
  );
end;
$$;

create or replace function public.winkelmail_klaar(p_bestelling_id uuid, p_soort text, p_gelukt boolean)
returns void
language sql
volatile
set search_path = ''
as $$
  update public.winkelbestellingen
  set mail_verstuurd_op = case when p_soort = 'koper' and p_gelukt then now() else mail_verstuurd_op end,
      mail_geclaimd_op = case when p_soort = 'koper' then null else mail_geclaimd_op end,
      melding_verstuurd_op = case when p_soort = 'byc' and p_gelukt then now() else melding_verstuurd_op end,
      melding_geclaimd_op = case when p_soort = 'byc' then null else melding_geclaimd_op end
  where id = p_bestelling_id;
$$;

-- ---------------------------------------------------------------------------
-- Public information for the thank-you page (no personal data).
-- ---------------------------------------------------------------------------
create or replace function public.winkel_status(p_bestelling_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'status', status,
    'nummer', nummer,
    'levering', levering,
    'totaal_cent', totaal_cent
  )
  from public.winkelbestellingen
  where id = p_bestelling_id;
$$;

-- ---------------------------------------------------------------------------
-- Office (beheer function, role kantoor)
-- ---------------------------------------------------------------------------
-- Orders in a period (Dutch dates, inclusive). Paid and refunded orders only:
-- open or failed orders are not something to send.
create or replace function public.winkel_bestellingen(p_van date, p_tot date)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', b.id,
    'nummer', b.nummer,
    'datum', coalesce(b.betaald_op, b.aangemaakt_op),
    'voornaam', b.voornaam,
    'achternaam', b.achternaam,
    'email', b.email,
    'telefoon', b.telefoon,
    'levering', b.levering,
    'adres', case when b.levering = 'verzenden'
                  then b.straat || ' ' || b.huisnummer || ', ' || b.postcode || ' ' || b.plaats end,
    'opmerking', b.opmerking,
    'producten', (select string_agg(r.aantal || ' × ' || r.product_naam || coalesce(' (' || r.maat || ')', ''), '; ' order by r.id)
                  from public.winkelregels r where r.bestelling_id = b.id),
    'verzendkosten_cent', b.verzendkosten_cent,
    'totaal_cent', b.totaal_cent,
    'status', b.status,
    'afgehandeld_op', b.afgehandeld_op,
    'mollie_betaling', b.mollie_payment_id
  ) order by b.aangemaakt_op desc), '[]'::jsonb)
  from public.winkelbestellingen b
  where b.status in ('betaald', 'terugbetaald')
    and (coalesce(b.betaald_op, b.aangemaakt_op) at time zone 'Europe/Amsterdam')::date between p_van and p_tot;
$$;

-- Mark as sent / picked up, or back to "to do". Returns false when unknown.
create or replace function public.winkel_afhandelen(p_id uuid, p_klaar boolean)
returns boolean
language plpgsql
volatile
set search_path = ''
as $$
begin
  update public.winkelbestellingen
  set afgehandeld_op = case when p_klaar then coalesce(afgehandeld_op, now()) else null end,
      bijgewerkt_op = now()
  where id = p_id and status in ('betaald', 'terugbetaald');
  return found;
end;
$$;

-- ---------------------------------------------------------------------------
-- Only the service role (the edge functions) may call these functions.
-- ---------------------------------------------------------------------------
revoke execute on function
  public.maak_winkelbestelling(jsonb, jsonb, integer),
  public.koppel_winkel_betaling(uuid, text),
  public.winkel_niet_gestart(uuid),
  public.verwerk_winkel_betaling(text, text, integer, integer),
  public.winkelmail_claim(uuid, text),
  public.winkelmail_klaar(uuid, text, boolean),
  public.winkel_status(uuid),
  public.winkel_bestellingen(date, date),
  public.winkel_afhandelen(uuid, boolean)
from public, anon, authenticated;

grant execute on function
  public.maak_winkelbestelling(jsonb, jsonb, integer),
  public.koppel_winkel_betaling(uuid, text),
  public.winkel_niet_gestart(uuid),
  public.verwerk_winkel_betaling(text, text, integer, integer),
  public.winkelmail_claim(uuid, text),
  public.winkelmail_klaar(uuid, text, boolean),
  public.winkel_status(uuid),
  public.winkel_bestellingen(date, date),
  public.winkel_afhandelen(uuid, boolean)
to service_role;
