// Turns one day of kolkostruva.bg CSV files (one per chain) into one clean CSV for load.sql.
// Usage: node scripts/prices/clean.mjs <folder with the unzipped files> <output.csv>
import { closeSync, openSync, readdirSync, readFileSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import { toMinor } from '../../supabase/functions/_shared/money.ts';

/** Rows of a CSV text. Quotes may follow spaces after a comma, as some chains write them. */
export function parseCsv(text) {
  const rows = [];
  let row = [], field = '', quoted = false, i = 0;
  while (i < text.length) {
    const ch = text[i++];
    if (quoted) {
      if (ch !== '"') field += ch;
      else if (text[i] === '"') (field += '"'), i++;
      else quoted = false;
    } else if (ch === '"' && !field.trim()) (field = ''), (quoted = true);
    else if (ch === ',') row.push(field), (field = '');
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i] === '\n') i++;
      row.push(field), rows.push(row), (row = []), (field = '');
    } else field += ch;
  }
  if (field || row.length) row.push(field), rows.push(row);
  return rows;
}

/** One file row as [town, store, code, name, category, price, promo], or null when it can't be used. */
export function cleanRow(row) {
  const [town = '', store = '', name = '', code = '', cat = '', price = '', promo = ''] = row.map((s) => s.replace(/"/g, '').trim());
  // Billa and Kaufland write whole euros as "3.".
  const priceMinor = toMinor(price.replace(/\.$/, ''), 'EUR');
  if (!store || !name || !code || !priceMinor || priceMinor <= 0 || store.length > 300 || name.length > 300 || code.length > 100 || town.length > 10) return null;
  // Chains write "no sale" as empty, 0 or the regular price.
  const promoMinor = toMinor(promo.replace(/\.$/, ''), 'EUR');
  const category = /^\d+$/.test(cat) && +cat >= 1 && +cat <= 101 ? +cat : null;
  // ЕКАТТЕ codes are 5 digits; chains add or drop leading zeros ("068134" is 68134, "151" is 00151).
  const ekatte = /^\d{1,6}$/.test(town) && +town < 100000 ? String(+town).padStart(5, '0') : town;
  return [ekatte, store, code, name, category, priceMinor, promoMinor && promoMinor > 0 && promoMinor < priceMinor ? promoMinor : null];
}

const csvField = (v) => (v === null ? '' : typeof v === 'number' ? String(v) : `"${v.replace(/"/g, '""')}"`);

if (import.meta.main) {
  const [dir, outPath] = process.argv.slice(2);
  const out = openSync(outPath, 'w');
  let kept = 0, skipped = 0;
  for (const file of readdirSync(dir).sort()) {
    // "Лидл България_131071587.csv": chain name, then the company's ЕИК.
    const m = file.match(/^(.+)_(\d{9,13})\.csv$/i);
    if (!m) continue;
    const lines = [];
    for (const row of parseCsv(readFileSync(join(dir, file), 'utf8').replace(/^﻿/, ''))) {
      if (row[0]?.includes('Населено')) continue;
      const clean = cleanRow(row);
      if (!clean) {
        if (row.some((s) => s.trim())) skipped++;
        continue;
      }
      lines.push([m[2], m[1].trim().slice(0, 200), ...clean].map(csvField).join(',') + '\n');
    }
    kept += lines.length;
    writeSync(out, lines.join(''));
  }
  closeSync(out);
  console.log(`kept ${kept} prices, skipped ${skipped} rows`);
}
