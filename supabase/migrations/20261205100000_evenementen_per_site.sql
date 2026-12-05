-- Events on more than one website (besluit 75).
-- Explanation in Dutch: docs/ticketsysteem.md ("Evenementen op bonisa.nl")
--
-- Until now every event was sold on jongerenzang.nl. An event can now also be
-- sold on bonisa.nl (first: the Sterrenavond). Per event:
--   site    which website sells it: links in the ticket mail, the page Mollie
--           returns to, and the sender of the ticket mail follow from it.
--   pagina  the address of the order form on that site, e.g. /sterrenavond/.
--           A form sent without JavaScript returns there with an error code.

alter table public.events
  add column site text not null default 'jongerenzang'
    check (site in ('jongerenzang', 'bonisa')),
  add column pagina text not null default '/tickets/'
    check (pagina ~ '^/([a-z0-9-]+/)*$' and char_length(pagina) <= 100);

-- The ticket mail needs to know the site. Same as before, plus 'site'.
-- (create or replace keeps the rights: only the service role may run it.)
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

  return (
    select jsonb_build_object(
      'order_id', v_order.id,
      'voornaam', v_order.voornaam,
      'achternaam', v_order.achternaam,
      'email', v_order.email,
      'aantal', v_order.aantal,
      'bedrag_cent', v_order.bedrag_cent,
      'toegang', v_order.toegang,
      'evenement', jsonb_build_object('naam', e.naam, 'begint_op', e.begint_op, 'locatie', e.locatie, 'site', e.site),
      'tickets', (select jsonb_agg(jsonb_build_object('volgnummer', t.volgnummer, 'code', t.code) order by t.volgnummer)
                  from public.tickets t where t.order_id = v_order.id)
    )
    from public.events e where e.id = v_order.event_id
  );
end;
$$;
