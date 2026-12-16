-- Saves the coordinates geocode.mjs found (placed.csv) on the shops.
-- Usage: psql "$SUPABASE_DB_URL" -f scripts/prices/place.sql
\set ON_ERROR_STOP on
begin;
create temp table placed (id bigint, lat double precision, lng double precision, precise boolean) on commit drop;
\copy placed from 'placed.csv' with (format csv)
update public.price_stores s set lat = p.lat, lng = p.lng, precise = p.precise from placed p where s.id = p.id;
commit;
