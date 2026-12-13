-- Repeating expenses, remembered category corrections, budgets per category and monthly recaps.

-- ---------------------------------------------------------------------------
-- Repeating expenses: rent, subscriptions. Each month's copy is an ordinary expense.
-- ---------------------------------------------------------------------------
create table public.repeating_expenses (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 300),
  amount_minor bigint not null check (amount_minor > 0),
  currency     text not null check (currency ~ '^[A-Z]{3}$'),
  merchant_id  uuid,
  category_id  uuid,
  -- Kept apart from next_on so "the 31st" returns to the 31st after a shorter month.
  day          int not null check (day between 1 and 31),
  next_on      date not null check (next_on >= '2000-01-01'),
  created_at   timestamptz not null default now(),
  foreign key (owner_id, merchant_id) references public.merchants (owner_id, id) on delete set null (merchant_id),
  foreign key (owner_id, category_id) references public.categories (owner_id, id) on delete set null (category_id)
);
create index repeating_expenses_owner_idx on public.repeating_expenses (owner_id, next_on);

-- The given day in the month after `d`, or that month's last day if it is shorter.
create function public.next_month_day(d date, day int) returns date
language sql immutable set search_path = '' as $$
  select (date_trunc('month', d::timestamp) + interval '1 month')::date - 1
    + least(day, extract(day from date_trunc('month', d::timestamp) + interval '2 months' - interval '1 day')::int);
$$;

-- add_expense gains p_repeat_from: the local day of this first expense when it repeats every month, else null.
drop function public.add_expense(uuid, text, bigint, text, timestamptz, uuid, uuid);
create function public.add_expense(
  p_id uuid, p_name text, p_amount_minor bigint, p_currency text,
  p_purchased_at timestamptz, p_merchant_id uuid, p_category_id uuid, p_repeat_from date default null
) returns void language sql security invoker set search_path = '' as $$
  with r as (
    insert into public.receipts (id, merchant_id, purchased_at, currency, total_minor, status)
    values (p_id, p_merchant_id, p_purchased_at, p_currency, p_amount_minor, 'processed')
    on conflict (id) do nothing
    returning id
  ), rep as (
    insert into public.repeating_expenses (name, amount_minor, currency, merchant_id, category_id, day, next_on)
    select p_name, p_amount_minor, p_currency, p_merchant_id, p_category_id,
      extract(day from p_repeat_from)::int, public.next_month_day(p_repeat_from, extract(day from p_repeat_from)::int)
    from r where p_repeat_from is not null
  )
  insert into public.receipt_items (receipt_id, name_original, unit_price_minor, total_price_minor, category_id)
  select r.id, p_name, p_amount_minor, p_amount_minor, p_category_id from r;
$$;

-- Adds every repeating expense that is due, including months missed while the app was closed; returns how many.
-- The row lock makes simultaneous calls wait, then find next_on already moved, so nothing is added twice.
-- next_on moves on for good, so an expense the user deletes doesn't come back.
create function public.add_due_expenses(p_today date) returns int
language plpgsql security invoker set search_path = '' as $$
declare
  e public.repeating_expenses;
  rid uuid;
  added int := 0;
  -- The phone's local day can be at most one ahead of the server's.
  today date := least(p_today, current_date + 1);
begin
  for e in select * from public.repeating_expenses where next_on <= today for update loop
    while e.next_on <= today loop
      -- Noon UTC falls on the same calendar day from UTC-12 to UTC+11.
      insert into public.receipts (merchant_id, purchased_at, currency, total_minor, status)
      values (e.merchant_id, (e.next_on + time '12:00') at time zone 'UTC', e.currency, e.amount_minor, 'processed')
      returning id into rid;
      insert into public.receipt_items (receipt_id, name_original, unit_price_minor, total_price_minor, category_id)
      values (rid, e.name, e.amount_minor, e.amount_minor, e.category_id);
      e.next_on := public.next_month_day(e.next_on, e.day);
      added := added + 1;
    end loop;
    update public.repeating_expenses set next_on = e.next_on where id = e.id;
  end loop;
  return added;
end;
$$;

-- ---------------------------------------------------------------------------
-- The category the user picked for a product. Scans use it instead of the model's choice.
-- ---------------------------------------------------------------------------
create table public.category_rules (
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_key    text not null check (char_length(item_key) between 1 and 300),
  category_id uuid not null,
  primary key (owner_id, item_key),
  foreign key (owner_id, category_id) references public.categories (owner_id, id) on delete cascade
);

-- ---------------------------------------------------------------------------
-- Monthly budget per category, with the currency it was set in (converted when shown).
-- ---------------------------------------------------------------------------
alter table public.categories
  add column monthly_budget_minor bigint check (monthly_budget_minor > 0),
  add column budget_currency text check (budget_currency ~ '^[A-Z]{3}$'),
  add constraint categories_budget_check check ((monthly_budget_minor is null) = (budget_currency is null));

-- ---------------------------------------------------------------------------
-- Monthly recaps: the written summary, and the facts it was written from so it is redone only when they change.
-- ---------------------------------------------------------------------------
create table public.monthly_recaps (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  month    text not null check (month ~ '^\d{4}-\d{2}$'),
  facts    text not null check (char_length(facts) <= 4000),
  summary  text not null check (char_length(summary) between 1 and 1000),
  primary key (owner_id, month)
);

-- Products whose latest unit price in [p_from, p_to) is higher than the last one paid in the 90 days before, biggest rise first.
create function public.price_rises(p_from timestamptz, p_to timestamptz)
returns table (item_key text, currency text, old_minor bigint, new_minor bigint)
language sql stable security invoker set search_path = '' as $$
  with latest as (
    select distinct on (i.name_normalized, r.currency, r.purchased_at >= p_from)
      i.name_normalized as k, r.currency as c, r.purchased_at >= p_from as recent, i.unit_price_minor as price
    from public.receipt_items i
    join public.receipts r on r.owner_id = i.owner_id and r.id = i.receipt_id
    where i.name_normalized is not null and r.status = 'processed'
      and r.purchased_at >= p_from - interval '90 days' and r.purchased_at < p_to
    order by i.name_normalized, r.currency, r.purchased_at >= p_from, r.purchased_at desc
  )
  select n.k, n.c, o.price, n.price
  from latest n join latest o on o.k = n.k and o.c = n.c and n.recent and not o.recent
  -- Under 2% is rounding; triple or more is nearly always a misread line or another package size.
  where o.price > 0 and n.price >= o.price * 1.02 and n.price < o.price * 3
  order by n.price::numeric / o.price desc
  limit 3;
$$;

-- ---------------------------------------------------------------------------
-- Access: each user sees only their own rows, anonymous callers nothing.
-- ---------------------------------------------------------------------------
alter table public.repeating_expenses enable row level security;
alter table public.category_rules     enable row level security;
alter table public.monthly_recaps     enable row level security;
create policy "own rows" on public.repeating_expenses for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "own rows" on public.category_rules for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "own rows" on public.monthly_recaps for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

revoke all on public.repeating_expenses, public.category_rules, public.monthly_recaps from anon;
grant select, insert, update, delete on public.repeating_expenses, public.category_rules to authenticated;
grant select, insert, update on public.monthly_recaps to authenticated;

revoke all on function public.add_expense, public.add_due_expenses, public.next_month_day, public.price_rises from public, anon;
grant execute on function public.add_expense, public.add_due_expenses, public.next_month_day, public.price_rises to authenticated;
