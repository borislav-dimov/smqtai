// RLS/constraint check: runs the migration on PGlite with stubbed Supabase auth/storage schemas.
// Usage: npm run test:db
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { readdirSync, readFileSync } from 'node:fs';
const db = new PGlite({ extensions: { pg_trgm } });
const A = '11111111-1111-1111-1111-111111111111', B = '22222222-2222-2222-2222-222222222222';
await db.exec(`
create role anon; create role authenticated;
create schema auth; create schema storage; create schema extensions;
create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create table storage.buckets (id text primary key, name text, public bool, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id serial primary key, bucket_id text, name text);
create function storage.foldername(name text) returns text[] language sql as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
alter table storage.objects enable row level security;
grant usage on schema public, auth, storage, extensions to authenticated, anon;
grant execute on all functions in schema auth to authenticated;
`);
const dir = new URL('../migrations/', import.meta.url);
for (const f of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
// Only storage is pre-granted (Supabase platform does this); public-table grants must come from the migrations.
await db.exec(`grant all on storage.objects to authenticated; grant usage on all sequences in schema storage to authenticated;`);
await db.exec(`insert into auth.users values ('${A}', '{"language":"bg"}'), ('${B}', '{}');`);
const as = async (uid, sql) => {
  await db.exec(`reset role; select set_config('test.uid', '${uid}', false); set role authenticated;`);
  return db.query(sql);
};
const expectFail = async (uid, sql, label) => {
  try { await as(uid, sql); console.log('FAIL (allowed):', label); process.exitCode = 1; } catch { console.log('ok blocked:', label); }
};
console.log('settings A', (await as(A, 'select language, currency, setup_completed from user_settings')).rows);
const m = (await as(A, `insert into merchants (name) values ('Shop') returning id`)).rows[0].id;
const r = (await as(A, `insert into receipts (merchant_id, purchased_at, currency, total_minor) values ('${m}', now(), 'BGN', 1999) returning id`)).rows[0].id;
await as(A, `insert into receipt_items (receipt_id, name_original, quantity, unit_price_minor, total_price_minor) values ('${r}', 'Milk', 1.5, 199, 299)`);
await as(A, `insert into receipt_files (receipt_id, storage_path, mime_type, size_bytes) values ('${r}', '${A}/${r}/f1', 'image/jpeg', 100)`);
await as(A, `insert into storage.objects (bucket_id, name) values ('receipts', '${A}/${r}/f1')`);
console.log('B sees receipts:', (await as(B, 'select count(*) from receipts')).rows[0].count, 'items:', (await as(B, 'select count(*) from receipt_items')).rows[0].count, 'objects:', (await as(B, 'select count(*) from storage.objects')).rows[0].count, 'settings:', (await as(B, 'select count(*) from user_settings')).rows[0].count);
await expectFail(B, `insert into receipts (owner_id, purchased_at, currency, total_minor) values ('${A}', now(), 'EUR', 1)`, 'B writes row owned by A');
const mb = (await as(B, `insert into merchants (name) values ('B shop') returning id`)).rows[0].id;
await expectFail(A, `insert into receipts (merchant_id, purchased_at, currency, total_minor) values ('${mb}', now(), 'EUR', 1)`, 'A references B merchant');
await expectFail(B, `insert into receipt_items (receipt_id, name_original, unit_price_minor, total_price_minor) values ('${r}', 'x', 1, 1)`, 'B adds item to A receipt');
await expectFail(B, `insert into storage.objects (bucket_id, name) values ('receipts', '${A}/x/y')`, 'B uploads into A folder');
await expectFail(A, `insert into receipt_files (receipt_id, storage_path, mime_type, size_bytes) values ('${r}', '${B}/${r}/f2', 'image/jpeg', 1)`, 'A file path outside own folder');
await expectFail(A, `insert into receipts (purchased_at, currency, total_minor) values (now(), 'EUR', -5)`, 'negative total');
await expectFail(A, `update user_settings set language = 'de'`, 'invalid language');
const upd = await as(B, `update receipts set total_minor = 0 where id = '${r}'`);
console.log('B update A receipt affected rows:', upd.affectedRows);
await as(A, `delete from merchants where id = '${m}'`);
console.log('receipt after merchant delete:', (await as(A, `select merchant_id, owner_id is not null as owner_kept from receipts`)).rows);
// Recurring items: 3 processed receipts with the same product -> visible to A only.
for (const [i, price] of [[3, 250], [2, 240], [1, 230]]) {
  const id = (await as(A, `insert into receipts (purchased_at, currency, total_minor, status) values (now() - interval '${i} days', 'EUR', ${price}, 'processed') returning id`)).rows[0].id;
  await as(A, `insert into receipt_items (receipt_id, name_original, name_normalized, unit_price_minor, total_price_minor) values ('${id}', 'MLK', 'milk 1l', ${price}, ${price})`);
}
const rec = (await as(A, `select item_key, purchases, last_unit_price_minor from recurring_items`)).rows;
console.log('A recurring:', rec);
if (rec[0]?.purchases !== 3 || Number(rec[0]?.last_unit_price_minor) !== 230) { console.log('FAIL: recurring view'); process.exitCode = 1; }
const bRec = (await as(B, `select count(*) from recurring_items`)).rows[0].count;
console.log('B sees A recurring:', bRec);
if (Number(bRec) !== 0) { console.log('FAIL: recurring leak'); process.exitCode = 1; }
// Hand-typed expense: saved once even when retried, and never with another user's category.
const EXP = '33333333-3333-3333-3333-333333333333';
const expense = (cat) => `select add_expense('${EXP}', 'Rent', 50000, 'EUR', now(), null, ${cat})`;
const catB = (await as(B, `insert into categories (name) values ('bills') returning id`)).rows[0].id;
await expectFail(A, expense(`'${catB}'`), 'A adds expense with B category');
await as(A, expense('null'));
await as(A, expense('null'));
const exp = (await as(A, `select r.status, count(i.id)::int items from receipts r join receipt_items i on i.receipt_id = r.id where r.id = '${EXP}' group by r.id`)).rows;
console.log('A expense:', exp);
if (exp[0]?.items !== 1 || exp[0]?.status !== 'processed') { console.log('FAIL: add_expense'); process.exitCode = 1; }
await as(A, `update receipts set status = 'duplicate' where id = '${EXP}'`);
await db.exec(`reset role; set role anon;`);
try { await db.query(expense('null')); console.log('FAIL (allowed): anon add_expense'); process.exitCode = 1; } catch { console.log('ok blocked: anon add_expense'); }
// Repeating expenses: missed months are filled in once, the 31st survives short months, deleted copies stay deleted.
const check = (ok, label, got) => { console.log(ok ? 'ok:' : 'FAIL:', label, got ?? ''); if (!ok) process.exitCode = 1; };
const REP = '44444444-4444-4444-4444-444444444444';
const repeat = `select add_expense('${REP}', 'Flat', 70000, 'EUR', '2026-01-31T10:00Z', null, null, '2026-01-31')`;
await as(A, repeat);
await as(A, repeat);
const due = async (uid, day) => (await as(uid, `select add_due_expenses('${day}') n`)).rows[0].n;
check((await due(B, '2026-04-30')) === 0, 'B cannot run A repeating expenses');
check((await due(A, '2026-04-30')) === 3, 'three missed months added');
check((await due(A, '2026-04-30')) === 0, 'nothing added twice');
const flat = `from receipts r join receipt_items i on i.receipt_id = r.id where i.name_original = 'Flat'`;
const days = (await as(A, `select to_char(r.purchased_at at time zone 'UTC', 'MM-DD') d ${flat} order by r.purchased_at`)).rows.map((x) => x.d);
check(days.join() === '01-31,02-28,03-31,04-30', 'month ends', days.join());
await as(A, `delete from receipts where id in (select r.id ${flat} and r.purchased_at > '2026-04-01')`);
check((await due(A, '2026-04-30')) === 0, 'deleted copy stays deleted');
await due(A, '2100-01-01');
check((await as(A, `select max(purchased_at) < now() + interval '3 days' ok from receipts`)).rows[0].ok, 'future days are capped');
await expectFail(A, `insert into repeating_expenses (name, amount_minor, currency, category_id, day, next_on) values ('x', 1, 'EUR', '${catB}', 1, '2026-01-01')`, 'A repeats into B category');
// Category corrections, category budgets and recaps.
await expectFail(A, `insert into category_rules (item_key, category_id) values ('milk 1l', '${catB}')`, 'A rule uses B category');
const catA = (await as(A, `insert into categories (name, monthly_budget_minor, budget_currency) values ('drinks', 5000, 'EUR') returning id`)).rows[0].id;
await as(A, `insert into category_rules (item_key, category_id) values ('milk 1l', '${catA}')`);
await as(A, `insert into monthly_recaps (month, facts, summary) values ('2026-11', '{}', 'ok')`);
check(Number((await as(B, `select (select count(*) from category_rules) + (select count(*) from monthly_recaps) + (select count(*) from repeating_expenses) n`)).rows[0].n) === 0, 'B sees none of A rules, recaps, repeating');
await expectFail(A, `update categories set budget_currency = null where id = '${catA}'`, 'budget without currency');
// Price rises: 250 -> 230 -> 300 is a rise over the last price before the period; a tenfold jump is a misread.
for (const [key, at, price] of [['rise', '2026-10-05', 250], ['rise', '2026-10-20', 230], ['rise', '2026-11-10', 300], ['drop', '2026-10-05', 300], ['drop', '2026-11-05', 200], ['misread', '2026-10-05', 100], ['misread', '2026-11-05', 1000]]) {
  const id = (await as(A, `insert into receipts (purchased_at, currency, total_minor, status) values ('${at}', 'EUR', ${price}, 'processed') returning id`)).rows[0].id;
  await as(A, `insert into receipt_items (receipt_id, name_original, name_normalized, unit_price_minor, total_price_minor) values ('${id}', 'X', '${key}', ${price}, ${price})`);
}
const rises = (await as(A, `select * from price_rises('2026-11-01', '2026-12-01')`)).rows;
check(rises.length === 1 && rises[0].item_key === 'rise' && Number(rises[0].old_minor) === 230 && Number(rises[0].new_minor) === 300, 'price rises', JSON.stringify(rises, (_, v) => (typeof v === 'bigint' ? Number(v) : v)));
check((await as(B, `select * from price_rises('2026-11-01', '2026-12-01')`)).rows.length === 0, 'B sees no A price rises');
await db.exec(`reset role; set role anon;`);
for (const q of [`select add_due_expenses('2026-04-30')`, `select * from price_rises('2026-11-01', '2026-12-01')`, `select * from monthly_recaps`])
  try { await db.query(q); check(false, `anon: ${q}`); } catch { console.log('ok blocked: anon', q); }
// Shopping list: private to its owner.
await as(A, `insert into shopping_items (name) values ('Milk')`);
check(Number((await as(B, `select count(*) from shopping_items`)).rows[0].count) === 0, 'B sees no A shopping list');
await expectFail(B, `insert into shopping_items (owner_id, name) values ('${A}', 'x')`, 'B writes to A shopping list');
await db.exec(`reset role; set role anon;`);
try { await db.query(`select * from shopping_items`); check(false, 'anon shopping list'); } catch { console.log('ok blocked: anon shopping list'); }
// Crash reports: users can add their own and read none.
const crash = (extra = '', value = '') => `insert into crash_reports (message, fatal, app_version, platform${extra}) values ('Error', true, '1.0.0', 'android 36'${value})`;
await as(A, crash());
await expectFail(B, crash(', owner_id', `, '${A}'`), 'B reports a crash as A');
await expectFail(A, `select * from crash_reports`, 'A reads crash reports');
await db.exec(`reset role; set role anon;`);
try { await db.query(crash()); check(false, 'anon crash report'); } catch { console.log('ok blocked: anon crash report'); }
await as(A, `insert into product_matches (item_key, matches) values ('milk 1l', '[]')`);
check(Number((await as(B, `select count(*) from product_matches`)).rows[0].count) === 0, 'B cannot see A product matches');
await expectFail(B, `insert into product_matches (owner_id, item_key) values ('${A}', 'x')`, 'B writes A product matches');
// Official prices: written only by the nightly loader, readable by any signed-in user, hidden from anon.
await db.exec(`reset role; insert into price_stores (chain_id, chain, town, name, last_seen) values ('131071587', 'Lidl', '68134', 'Shop 1', current_date);
  insert into price_products (chain_id, code, name, category, last_seen) values ('131071587', '1', 'Milk 1 l', 6, current_date);
  insert into store_prices select s.id, p.id, 149, null from price_stores s, price_products p;`);
check((await as(B, `select count(*)::int n from store_prices`)).rows[0].n === 1, 'B reads official prices');
check((await as(B, `select ids from price_candidates('прясно мляко 1 л')`)).rows.length === 0 && (await as(B, `select ids from price_candidates('milk')`)).rows.length === 1, 'price_candidates finds similar names');
await db.exec(`reset role; insert into price_products (chain_id, code, name, last_seen) select '111111111', g::text, 'Яйца ' || g, current_date from generate_series(1, 200) g;
  insert into price_products (chain_id, code, name, last_seen) values ('131071587', '2', 'Яйца кокоши размер M 10 броя в кутия', current_date);`);
check((await as(B, `select name from price_candidates('яйца')`)).rows.some((r) => r.name.startsWith('Яйца кокоши')), 'price_candidates keeps every chain');
await db.exec(`reset role; set role anon;`);
try { await db.query(`select * from price_candidates('milk')`); check(false, 'anon price_candidates'); } catch { console.log('ok blocked: anon price_candidates'); }
await expectFail(A, `update store_prices set price_minor = 1`, 'A changes an official price');
await expectFail(A, `insert into price_products (chain_id, code, name, last_seen) values ('131071587', '2', 'x', current_date)`, 'A adds an official product');
await db.exec(`reset role; set role anon;`);
try { await db.query(`select * from store_prices`); check(false, 'anon official prices'); } catch { console.log('ok blocked: anon official prices'); }
await db.exec(`reset role; delete from auth.users where id = '${A}'`);
console.log('rows left for A after account delete:', (await db.query(`select (select count(*) from receipts) r, (select count(*) from receipt_items) i, (select count(*) from profiles where user_id='${A}') p`)).rows);
