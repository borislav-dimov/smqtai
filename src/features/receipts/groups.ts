export type Group<T> = { id: string; rows: T[] };

/** Receipts (newest first) under 'today', 'yesterday' and then each month as 'YYYY-MM', by the phone's calendar. */
export function groupByDate<T extends { purchased_at: string }>(receipts: T[], now: Date): Group<T>[] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime();
  const groups = new Map<string, T[]>();
  for (const r of receipts) {
    const d = new Date(r.purchased_at);
    const id = d.getTime() >= today ? 'today' : d.getTime() >= yesterday ? 'yesterday' : monthOf(d);
    const rows = groups.get(id);
    if (rows) rows.push(r);
    else groups.set(id, [r]);
  }
  return [...groups].map(([id, rows]) => ({ id, rows }));
}

export const monthOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
