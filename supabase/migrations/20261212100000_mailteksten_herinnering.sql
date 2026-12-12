-- Ticket mail texts per event, and a reminder with the tickets shortly before
-- the event (besluit 81). Explanation in Dutch: docs/ticketsysteem.md
-- ("Teksten van de ticketmail" and "Herinnering met tickets").
--
-- mailteksten  texts of the ticket mail that office changed in /beheer/.
--              Missing key = the standard text (ticketmail.ts).
-- herinnering  same for the reminder: subject, heading and introduction.
-- herinneringen  one row per time office sends the reminder: who, when, how many.
-- orders.herinnering_id       the round this order last got the reminder in.
-- orders.herinnering_mislukt  the round in which sending to this order failed
--                             (e.g. an address that does not exist); such an
--                             order is skipped for the rest of that round.

alter table public.events
  add column mailteksten jsonb not null default '{}'::jsonb check (jsonb_typeof(mailteksten) = 'object'),
  add column herinnering jsonb not null default '{}'::jsonb check (jsonb_typeof(herinnering) = 'object');

create table public.herinneringen (
  id            uuid primary key default gen_random_uuid(),
  event_id      uuid not null references public.events (id) on delete cascade,
  gestart_op    timestamptz not null default now(),
  gestart_door  text not null check (char_length(gestart_door) <= 254),
  klaar_op      timestamptz,
  verstuurd     integer not null default 0,
  mislukt       integer not null default 0
);
create index herinneringen_event_idx on public.herinneringen (event_id, gestart_op desc);
comment on table public.herinneringen is 'Elke keer dat kantoor de herinnering met tickets verstuurt: wie, wanneer, hoeveel.';

alter table public.orders
  add column herinnering_id uuid references public.herinneringen (id) on delete set null,
  add column herinnering_mislukt uuid references public.herinneringen (id) on delete set null;

alter table public.herinneringen enable row level security;
revoke all on public.herinneringen from anon, authenticated;

-- What both mails need about one order. Shared by the ticket mail and the reminder.
create or replace function public.ticketmail_gegevens(p_order public.orders)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'order_id', p_order.id,
    'voornaam', p_order.voornaam,
    'achternaam', p_order.achternaam,
    'email', p_order.email,
    'aantal', p_order.aantal,
    'bedrag_cent', p_order.bedrag_cent,
    'toegang', p_order.toegang,
    'evenement', jsonb_build_object('naam', e.naam, 'begint_op', e.begint_op, 'locatie', e.locatie, 'site', e.site,
                                    'mailteksten', e.mailteksten, 'herinnering', e.herinnering),
    'tickets', (select jsonb_agg(jsonb_build_object('volgnummer', t.volgnummer, 'code', t.code) order by t.volgnummer)
                from public.tickets t where t.order_id = p_order.id)
  )
  from public.events e where e.id = p_order.event_id;
$$;

-- Same as before, now with the texts of the event.
create or replace function public.ticketmail_claim(p_order_id uuid, p_opnieuw boolean default false)
returns jsonb
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_order public.orders;
begin
  update public.orders o
  set mail_geclaimd_op = now()
  where o.id = p_order_id
    and o.status = 'betaald'
    and (p_opnieuw or o.mail_verstuurd_op is null)
    and (o.mail_geclaimd_op is null or o.mail_geclaimd_op < now() - interval '5 minutes')
  returning * into v_order;

  if not found then
    return null;
  end if;
  return public.ticketmail_gegevens(v_order);
end;
$$;

-- ---------------------------------------------------------------------------
-- Reminder
-- ---------------------------------------------------------------------------
-- Status of the latest round for an event, plus how many paid orders there are.
create or replace function public.herinnering_status(p_slug text)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with e as (select id from public.events where slug = p_slug),
       h as (select * from public.herinneringen where event_id = (select id from e)
             order by gestart_op desc limit 1)
  select jsonb_build_object(
    'betaald', (select count(*) from public.orders where event_id = (select id from e) and status = 'betaald'),
    'laatste', (select to_jsonb(h) from h),
    'over', (select count(*) from public.orders o, h
             where o.event_id = h.event_id and o.status = 'betaald'
               and o.herinnering_id is distinct from h.id and o.herinnering_mislukt is distinct from h.id)
  );
$$;

-- Starts a new round. Refused while the previous round still has mails to send.
create or replace function public.herinnering_starten(p_slug text, p_door text)
returns jsonb
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_event uuid;
  v_status jsonb;
  v_id uuid;
begin
  select id into v_event from public.events where slug = p_slug for update;
  if not found then
    raise exception 'onbekend_evenement';
  end if;
  v_status := public.herinnering_status(p_slug);
  if v_status -> 'laatste' <> 'null'::jsonb and (v_status ->> 'over')::int > 0 then
    raise exception 'herinnering_bezig';
  end if;
  insert into public.herinneringen (event_id, gestart_door) values (v_event, p_door) returning id into v_id;
  return public.herinnering_status(p_slug);
end;
$$;

-- Claims the next order that has not had the reminder in this round, and
-- returns what the mail needs. Null when there is nobody left.
create or replace function public.herinnering_claim(p_herinnering uuid)
returns jsonb
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_order public.orders;
begin
  select o.* into v_order
  from public.orders o
  join public.herinneringen h on h.id = p_herinnering and h.event_id = o.event_id
  where o.status = 'betaald'
    and o.herinnering_id is distinct from p_herinnering
    and o.herinnering_mislukt is distinct from p_herinnering
    and (o.mail_geclaimd_op is null or o.mail_geclaimd_op < now() - interval '5 minutes')
  order by o.betaald_op, o.id
  limit 1
  for update of o skip locked;

  if not found then
    return null;
  end if;
  update public.orders set mail_geclaimd_op = now() where id = v_order.id;
  return public.ticketmail_gegevens(v_order);
end;
$$;

-- After sending. p_uitkomst: 'verstuurd', 'mislukt' (skip this order in this
-- round) or 'later' (temporary problem: try again in the next batch).
create or replace function public.herinnering_klaar(p_order_id uuid, p_herinnering uuid, p_uitkomst text)
returns void
language plpgsql
volatile
set search_path = ''
as $$
begin
  update public.orders
  set mail_geclaimd_op = null,
      herinnering_id = case when p_uitkomst = 'verstuurd' then p_herinnering else herinnering_id end,
      herinnering_mislukt = case when p_uitkomst = 'mislukt' then p_herinnering else herinnering_mislukt end
  where id = p_order_id;
  update public.herinneringen
  set verstuurd = verstuurd + (p_uitkomst = 'verstuurd')::int,
      mislukt = mislukt + (p_uitkomst = 'mislukt')::int
  where id = p_herinnering;
end;
$$;

-- Marks the round as finished once nobody is left.
create or replace function public.herinnering_afronden(p_herinnering uuid)
returns void
language sql
volatile
set search_path = ''
as $$
  update public.herinneringen h
  set klaar_op = now()
  where h.id = p_herinnering and h.klaar_op is null
    and not exists (select 1 from public.orders o
                    where o.event_id = h.event_id and o.status = 'betaald'
                      and o.herinnering_id is distinct from h.id and o.herinnering_mislukt is distinct from h.id);
$$;

-- Rights: only the service role (see 20261107120000_rechten_dichtzetten.sql).
revoke execute on function
  public.ticketmail_gegevens(public.orders),
  public.herinnering_status(text),
  public.herinnering_starten(text, text),
  public.herinnering_claim(uuid),
  public.herinnering_klaar(uuid, uuid, text),
  public.herinnering_afronden(uuid)
from public, anon, authenticated;

grant execute on function
  public.ticketmail_gegevens(public.orders),
  public.herinnering_status(text),
  public.herinnering_starten(text, text),
  public.herinnering_claim(uuid),
  public.herinnering_klaar(uuid, uuid, text),
  public.herinnering_afronden(uuid)
to service_role;
