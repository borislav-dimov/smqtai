// Finds coordinates for shops not looked up yet: the street address through OpenStreetMap's Nominatim for up to
// [max] shops, otherwise the centre of the shop's town (from towns.json, OpenStreetMap places by ЕКАТТЕ code).
// precise is true at the street address, false when the address couldn't be found, and empty for shops left at
// their town's centre until a later night looks them up.
// Usage: node scripts/prices/geocode.mjs <todo.csv: id,town,name> <out.csv: id,lat,lng,precise> [max lookups]
import { readFileSync, writeFileSync } from 'node:fs';
import { parseCsv } from './clean.mjs';

const TOWNS = JSON.parse(readFileSync(new URL('./towns.json', import.meta.url), 'utf8'));

/** "Ф01 - УЛ. ОБОРИЩЕ №72" -> "ОБОРИЩЕ 72": the street name and number, without its type, or null. */
export function streetOf(store) {
  // A street beats a housing estate ("ж.к. Обеля, ул. Дико Илиев 6" is on Дико Илиев).
  for (const type of ['ул|улица|бул|булевард|пл|площад|шосе', 'ж\\.?\\s?к|кв|квартал']) {
    const m = store.match(new RegExp(`(?<!\\p{L})(?:${type})(?:\\.\\s*|\\s+)(.+)$`, 'iu'));
    if (!m) continue;
    const street = m[1]
      .split(/,|\/|\(|\s(?:ет|вх|бл|блок|офис|магазин)(?=[\s.\d]|$)|\s?бл\./i)[0]
      .replace(/[№"„“”]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (/\p{L}{3}/u.test(street)) return street;
  }
  return null;
}

/** Distance in km between two points. */
export function km(a, b) {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

async function nominatim(query) {
  const url = new URL('https://nominatim.openstreetmap.org/search');
  for (const [k, v] of Object.entries({ format: 'jsonv2', limit: '1', countrycodes: 'bg', ...query })) url.searchParams.set(k, v);
  // Nominatim allows one request a second.
  await new Promise((r) => setTimeout(r, 1100));
  const res = await fetch(url, { headers: { 'User-Agent': 'smqtai-prices/1.0', 'Accept-Language': 'bg' } });
  if (!res.ok) throw new Error(`nominatim ${res.status}`);
  const [hit] = await res.json();
  return hit ? { lat: Number(hit.lat), lng: Number(hit.lon) } : null;
}

if (import.meta.main) {
  const [todoPath, outPath, max = '1200'] = process.argv.slice(2);
  const todo = parseCsv(readFileSync(todoPath, 'utf8')).filter((r) => r.length >= 3);
  const out = [];
  let precise = 0, refused = 0, lookups = Number(max);
  for (const [id, code, name] of todo) {
    const town = TOWNS[code];
    if (!town) continue;
    const centre = { lat: town[1], lng: town[2] };
    const street = streetOf(name);
    let hit = null, tried = !street;
    if (street && lookups > 0) {
      lookups--;
      try {
        // The structured search is exact; the free-text one forgives a missing street type or odd spelling.
        hit = (await nominatim({ street, city: town[0] })) ?? (await nominatim({ q: `${street}, ${town[0]}` }));
        refused = 0;
        tried = true;
      } catch (e) {
        // Left at the town centre, so the next night tries again; a run of refusals means Nominatim wants a break.
        console.log(`skipped ${id}: ${e.message}`);
        if (++refused >= 5) lookups = 0;
      }
    }
    // A hit far from the town is another street with the same name.
    const ok = !!hit && km(hit, centre) < 25;
    if (ok) precise++;
    const p = ok ? hit : centre;
    out.push(`${id},${p.lat.toFixed(6)},${p.lng.toFixed(6)},${ok || tried ? ok : ''}\n`);
  }
  writeFileSync(outPath, out.join(''));
  console.log(`placed ${out.length} shops, ${precise} at their street address`);
}
