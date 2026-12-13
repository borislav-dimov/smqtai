// RLS/constraint check: runs the migration on PGlite with stubbed Supabase auth/storage schemas.
// Usage: npm run test:db
import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';
const db = new PGlite();
const A = '11111111-1111-1111-1111-111111111111', B = '22222222-2222-2222-2222-222222222222';
await db.exec(`
create role anon; create role authenticated;
create schema auth; create schema storage;
create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create table storage.buckets (id text primary key, name text, public bool, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id serial primary key, bucket_id text, name text);
create function storage.foldername(name text) returns text[] language sql as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
alter table storage.objects enable row level security;
grant usage on schema public, auth, storage to authenticated, anon;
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
await as(A, `insert into price_offers (item_key, offers) values ('milk 1l', '[]')`);
console.log('B sees A offers:', (await as(B, `select count(*) from price_offers`)).rows[0].count);
await expectFail(B, `insert into price_offers (owner_id, item_key) values ('${A}', 'x')`, 'B writes A offers');
await db.exec(`reset role; delete from auth.users where id = '${A}'`);
console.log('rows left for A after account delete:', (await db.query(`select (select count(*) from receipts) r, (select count(*) from receipt_items) i, (select count(*) from profiles where user_id='${A}') p`)).rows);
