// Fills the jury's test account with six months of sample receipts, through the same public API and RLS as the app.
// Usage: npm run seed:test           (stops if the account already has receipts)
//        npm run seed:test reset (deletes everything bought in that account first)
// Needs TEST_EMAIL and TEST_PASSWORD in .env, for an account made only for testing.
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';

const { EXPO_PUBLIC_SUPABASE_URL: url, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key, TEST_EMAIL: email, TEST_PASSWORD: password } = process.env;
if (!url || !key || !email || !password) throw new Error('Set TEST_EMAIL and TEST_PASSWORD in .env first.');

// [name, category, unit price in euro cents, quantity]
const WEEKLY = [
  ['Прясно мляко 1 л', 'dairy_eggs', 165, 2],
  ['Хляб пълнозърнест', 'bakery', 119, 2],
  ['Яйца 10 бр.', 'dairy_eggs', 289, 1],
  ['Банани', 'produce', 159, 1.2],
  ['Домати', 'produce', 249, 0.85],
  ['Пилешко филе', 'meat_fish', 699, 0.75],
];
const EXTRA = [
  [['Кафе мляно 250 г', 'drinks', 499, 1], ['Ориз 1 кг', 'pantry', 219, 1]],
  [['Препарат за съдове', 'household', 229, 1], ['Шоколад', 'snacks_sweets', 145, 2]],
  [['Минерална вода 1.5 л', 'drinks', 65, 6], ['Сирене 400 г', 'dairy_eggs', 479, 1]],
  [['Шампоан', 'personal_care', 399, 1], ['Замразен грах', 'frozen', 189, 1]],
];

const receipts = [];
const items = [];
const add = (daysAgo, shop, lines) => {
  const id = randomUUID();
  const rows = lines.map(([name, category, unit, quantity]) => ({
    receipt_id: id, name_original: name, name_normalized: name.toLowerCase(), quantity, unit_price_minor: unit, total_price_minor: Math.round(unit * quantity), category,
  }));
  items.push(...rows);
  receipts.push({ id, shop, purchased_at: new Date(Date.now() - daysAgo * 864e5).toISOString(), currency: 'EUR', total_minor: rows.reduce((s, r) => s + r.total_price_minor, 0), status: 'processed' });
};
for (let week = 0; week < 26; week++) {
  // Prices climb about 8% over the half year, so price history has something to show.
  const price = (lines, factor = 1) => lines.map(([n, c, unit, q]) => [n, c, Math.round(unit * factor * (1.08 - week * 0.003)), q]);
  const day = week * 7 + 1;
  if (week % 3 === 2) add(day, 'Квартален магазин Пример', price([...WEEKLY.slice(0, 4), ...EXTRA[week % 4]], 1.06));
  else add(day, 'Супермаркет Пример', price([...WEEKLY, ...EXTRA[week % 4]]));
  if (week % 2 === 0) add(day + 2, 'Бензиностанция Пример', price([['Бензин A95', 'fuel', 129, 28]]));
  if (week % 2 === 1) add(day + 3, 'Кафе Пример', [['Обедно меню', 'eating_out', 750, 1], ['Капучино', 'eating_out', 230, 1]]);
  if (week % 4 === 1) add(day + 4, 'Ток Пример', [['Сметка за ток', 'bills', 4200 + week * 35, 1]]);
  if (week % 8 === 3) add(day + 5, 'Аптека Пример', [['Витамин C', 'health', 549, 1]]);
}

const db = createClient(url, key, { auth: { persistSession: false } });
const ok = ({ data, error }) => {
  if (error) throw error;
  return data;
};
const { user } = ok(await db.auth.signInWithPassword({ email, password }));

const { count, error } = await db.from('receipts').select('id', { count: 'exact', head: true });
if (error) throw error;
if (count && !process.argv.includes('reset')) throw new Error(`This account already has ${count} receipts. Run npm run seed:test reset to delete them and start over.`);

const paths = ok(await db.from('receipt_files').select('storage_path')).map((f) => f.storage_path);
if (paths.length) ok(await db.storage.from('receipts').remove(paths));
ok(await db.from('receipts').delete().eq('owner_id', user.id));
ok(await db.from('merchants').delete().eq('owner_id', user.id));

const idsByName = (rows) => new Map(rows.map((r) => [r.name, r.id]));
const unique = (list) => [...new Set(list)].map((name) => ({ name }));
const shops = idsByName(ok(await db.from('merchants').insert(unique(receipts.map((r) => r.shop))).select('id, name')));
ok(await db.from('categories').upsert(unique(items.map((i) => i.category)), { onConflict: 'owner_id,name', ignoreDuplicates: true }));
const categories = idsByName(ok(await db.from('categories').select('id, name')));

ok(await db.from('receipts').insert(receipts.map(({ shop, ...r }) => ({ ...r, merchant_id: shops.get(shop) }))));
ok(await db.from('receipt_items').insert(items.map(({ category, ...i }) => ({ ...i, category_id: categories.get(category) }))));
// Marks the account as set up, so signing in opens Home straight away.
ok(await db.from('profiles').update({ display_name: 'Тест', country: 'BG' }).eq('user_id', user.id));
ok(await db.from('user_settings').update({ language: 'bg', currency: 'EUR', monthly_budget_minor: 35000, setup_completed: true }).eq('user_id', user.id));
console.log(`Added ${receipts.length} receipts with ${items.length} products.`);
