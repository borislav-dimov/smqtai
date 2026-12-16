-- Cheaper offers from the official prices instead of a web search.

-- Where each shop is: lat/lng stay null until scripts/prices/geocode.mjs has placed it; precise is false when only
-- the town's centre is known. Shops loaded before town codes were padded to 5 digits are dropped and reloaded.
alter table public.price_stores add column precise boolean;
delete from public.price_stores where town !~ '^\d{5}$';
create index price_stores_place_idx on public.price_stores (lat, lng) where lat is not null;

-- Products whose name looks like a shopper's product name, one row per distinct name with the ids of every chain
-- that sells it under that name. The server lets Gemini choose the real matches among them.
create extension if not exists pg_trgm with schema extensions;
create index price_products_name_idx on public.price_products using gin (lower(name) extensions.gin_trgm_ops);

create function public.price_candidates(p_query text)
returns table (name text, ids bigint[])
language sql stable security invoker set search_path = '' set pg_trgm.word_similarity_threshold = 0.4 as $$
  select min(p.name), array_agg(p.id order by p.id)
  from public.price_products p
  where lower(p_query) operator(extensions.<%) lower(p.name)
  group by lower(p.name)
  -- Among names that contain the words, the closest whole name first: "банани" before "пюре с банани".
  order by max(extensions.word_similarity(lower(p_query), lower(p.name))) desc, max(extensions.similarity(lower(p_query), lower(p.name))) desc, min(p.name)
  limit 60;
$$;
revoke all on function public.price_candidates from public, anon;
grant execute on function public.price_candidates to authenticated;

-- The old cache held web-search results; it now holds which official products match each of the user's products.
delete from public.price_offers;
alter table public.price_offers rename to product_matches;
alter table public.product_matches rename column offers to matches;
alter table public.product_matches drop column sources;
