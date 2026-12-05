-- Test data for local development only (`supabase db reset`).
-- Never used in the real project. The real event is created as described in
-- docs/ticketsysteem.md.
insert into public.events (slug, naam, begint_op, locatie, prijs_cent, max_tickets,
                           max_per_bestelling, verkoop_open_vanaf, verkoop_dicht_op)
values ('jongerenzang-2027', 'Katwijkse Jongerenzang 2027', '2027-05-21 19:45:00+02',
        'Nieuwe Kerk Katwijk', 450, 500, 10, now() - interval '1 day', null);

-- A second test event with its own page (docs/sterrenavond.md, besluit 78).
insert into public.events (slug, naam, begint_op, locatie, prijs_cent, max_tickets,
                           max_per_bestelling, verkoop_open_vanaf, verkoop_dicht_op, site, pagina)
values ('sterrenavond-2027', 'Sterrenavond op de Veluwe', '2027-02-12 19:00:00+01',
        'Veenweg 185, Ermelo', 1500, 40, 10, now() - interval '1 day', null, 'jongerenzang', '/sterrenavond/');
