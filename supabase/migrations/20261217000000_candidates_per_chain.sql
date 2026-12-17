-- The 60 closest names were mostly the short names of small chains, so a product like eggs matched nothing in the big
-- chains' shops. Now each chain's 3 closest names make the list (up to 150), with the ids of every chain using them.
-- Loads pg_trgm first, so its threshold setting below is known; an unknown one may only be set by a superuser.
select extensions.word_similarity('a', 'a');
create or replace function public.price_candidates(p_query text)
returns table (name text, ids bigint[])
language sql stable security invoker set search_path = '' set pg_trgm.word_similarity_threshold = 0.4 as $$
  with hits as (
    select p.id, p.chain_id, p.name, lower(p.name) as key,
      extensions.word_similarity(lower(p_query), lower(p.name)) as w,
      extensions.similarity(lower(p_query), lower(p.name)) as s
    from public.price_products p
    where lower(p_query) operator(extensions.<%) lower(p.name)
  ), top as (
    select key from (select key, row_number() over (partition by chain_id order by w desc, s desc, name) as r from hits) x
    where r <= 3
  )
  select min(h.name), array_agg(h.id order by h.id)
  from hits h
  where h.key in (select key from top)
  group by h.key
  -- Among names that contain the words, the closest whole name first: "банани" before "пюре с банани".
  order by max(h.w) desc, max(h.s) desc, min(h.name)
  limit 150;
$$;

-- Matches found with the old list are worked out again.
delete from public.product_matches;
