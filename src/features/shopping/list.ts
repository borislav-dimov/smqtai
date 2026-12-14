export type ShoppingItem = { id: string; name: string; done: boolean };
export type Change = { type: 'add'; item: ShoppingItem } | { type: 'tick'; id: string; done: boolean } | { type: 'clear' };

/** The list after a change, shown before the server has answered. */
export function applyChange(list: ShoppingItem[], change: Change): ShoppingItem[] {
  if (change.type === 'add') return [...list, change.item];
  if (change.type === 'clear') return list.filter((i) => !i.done);
  return list.map((i) => (i.id === change.id ? { ...i, done: change.done } : i));
}

/** The change that puts `name` on the list: a ticked item comes back, one already waiting needs nothing. */
export function additionOf(list: ShoppingItem[], name: string, id: string): Change | null {
  const clean = name.trim();
  if (!clean) return null;
  const same = list.find((i) => i.name.toLowerCase() === clean.toLowerCase());
  if (!same) return { type: 'add', item: { id, name: clean, done: false } };
  return same.done ? { type: 'tick', id: same.id, done: false } : null;
}
