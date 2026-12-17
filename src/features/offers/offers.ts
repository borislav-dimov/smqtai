import type { PackUnit } from '@/types/db';

export type Base = 'kg' | 'l' | 'pc';
/** An official product the server matched to the shopper's product; ids are the same name in every chain. */
export type Match = { ids: number[]; name: string; same_product: boolean; amount: number; unit: PackUnit };
/** The shopper's own package and price per kg / l / piece, in the currency they paid. */
export type Reference = { amount: number; unit: PackUnit; base: Base; unit_price_minor: number; currency: string };
export type Store = { id: number; chain: string; name: string; lat: number | null; lng: number | null; precise: boolean | null };
export type PriceRow = { product_id: number; price_minor: number; promo_minor: number | null; store: Store };
export type Point = { lat: number; lng: number };

export type Offer = {
  store: Store;
  /** Chain without the company name: "ФАНТАСТИКО (ФАНТАСТИКО ГРУП ООД)" -> "ФАНТАСТИКО". */
  chain: string;
  /** Distance from the user; null without their location or when only the shop's town is known. */
  km: number | null;
  name: string;
  same_product: boolean;
  amount: number;
  unit: PackUnit;
  /** What the package costs today: the sale price when there is one. */
  price_minor: number;
  regular_minor: number;
  on_sale: boolean;
  base: Base;
  unit_price_minor: number;
  /** How much less one package of the shopper's size costs here; null when it can't be compared. */
  save_minor: number | null;
};

/** Shops further than this are not searched. */
export const RADIUS_KM = 15;

const TO_BASE: Record<PackUnit, [Base, number]> = { g: ['kg', 0.001], kg: ['kg', 1], ml: ['l', 0.001], l: ['l', 1], pc: ['pc', 1] };

/** Distance in km between two points. */
export function km(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/** The square around `p` that holds every point within `r` km. */
export function around(p: Point, r: number) {
  const dLat = r / 111.32;
  const dLng = r / (111.32 * Math.cos((p.lat * Math.PI) / 180));
  return { south: p.lat - dLat, north: p.lat + dLat, west: p.lng - dLng, east: p.lng + dLng };
}

/**
 * The first `n` shops of each chain, in order. A chain's own brand costs the same in all its shops, so without this
 * its 30 shops nearby would fill the whole list and hide every other chain.
 */
export function fewPerChain<T extends { chain: string }>(sorted: T[], n = 3) {
  const seen = new Map<string, number>();
  return sorted.filter((o) => {
    seen.set(o.chain, (seen.get(o.chain) ?? 0) + 1);
    return seen.get(o.chain)! <= n;
  });
}

export const chainName = (chain: string) => chain.replace(/\s*\(.*\)\s*$/, '').trim() || chain;

/**
 * Shops selling a match cheaper than the shopper paid, per kg / l / piece, cheapest first: one row per shop with a
 * known distance, one per chain for the rest. `paid` is the shopper's price per unit in euro, or null when it can't be compared.
 */
export function pickOffers(rows: PriceRow[], matches: Match[], ref: Reference | null, paid: number | null, here: Point | null): Offer[] {
  const byId = new Map(matches.flatMap((m) => m.ids.map((id) => [id, m] as const)));
  const best = new Map<string, Offer>();
  for (const r of rows) {
    const m = byId.get(r.product_id);
    if (!m) continue;
    const [base, factor] = TO_BASE[m.unit];
    if (ref && base !== ref.base) continue;
    const price = r.promo_minor ?? r.price_minor;
    const unit = Math.round(price / (m.amount * factor));
    if (paid !== null && unit >= paid) continue;
    const placed = here && r.store.lat !== null && r.store.lng !== null && r.store.precise ? km(here, { lat: r.store.lat, lng: r.store.lng }) : null;
    if (placed !== null && placed > RADIUS_KM) continue;
    const refSize = ref ? ref.amount * TO_BASE[ref.unit][1] : null;
    const offer: Offer = {
      store: r.store,
      chain: chainName(r.store.chain),
      km: placed,
      name: m.name,
      same_product: m.same_product,
      amount: m.amount,
      unit: m.unit,
      price_minor: price,
      regular_minor: r.price_minor,
      on_sale: r.promo_minor !== null,
      base,
      unit_price_minor: unit,
      save_minor: paid !== null && refSize ? Math.round((paid - unit) * refSize) : null,
    };
    // Shops without a known distance can't be told apart on a map, so each chain shows only its cheapest one.
    const key = placed !== null ? `s${r.store.id}` : `c${offer.chain}`;
    const seen = best.get(key);
    if (!seen || unit < seen.unit_price_minor || (unit === seen.unit_price_minor && (offer.km ?? Infinity) < (seen.km ?? Infinity))) best.set(key, offer);
  }
  return fewPerChain([...best.values()].sort((a, b) => a.unit_price_minor - b.unit_price_minor || (a.km ?? Infinity) - (b.km ?? Infinity))).slice(0, 30);
}
