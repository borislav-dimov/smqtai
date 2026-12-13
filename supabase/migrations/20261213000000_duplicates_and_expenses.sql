-- 'duplicate': the scanner thinks this receipt was already saved. Totals only count 'processed' rows,
-- so it stays out of them until the user chooses to keep both.
alter table public.receipts drop constraint receipts_status_check;
alter table public.receipts add constraint receipts_status_check check (status in ('pending', 'processed', 'failed', 'duplicate'));

-- Expense typed in by hand: one receipt with one item, saved together or not at all.
-- Retrying with the same id (lost connection) changes nothing. Runs as the caller, so RLS applies.
create function public.add_expense(
  p_id uuid, p_name text, p_amount_minor bigint, p_currency text,
  p_purchased_at timestamptz, p_merchant_id uuid, p_category_id uuid
) returns void language sql security invoker set search_path = '' as $$
  with r as (
    insert into public.receipts (id, merchant_id, purchased_at, currency, total_minor, status)
    values (p_id, p_merchant_id, p_purchased_at, p_currency, p_amount_minor, 'processed')
    on conflict (id) do nothing
    returning id
  )
  insert into public.receipt_items (receipt_id, name_original, unit_price_minor, total_price_minor, category_id)
  select r.id, p_name, p_amount_minor, p_amount_minor, p_category_id from r;
$$;

revoke all on function public.add_expense from public, anon;
grant execute on function public.add_expense to authenticated;
