export type BudgetLevel = 0 | 80 | 100;
/** Alert level per budget: 'total' or a category key. */
export type BudgetLevels = Record<string, BudgetLevel>;

/** Highest alert threshold reached: 80 or 100 percent of the budget, or 0. */
export function budgetLevel(spent: number, budget: number): BudgetLevel {
  if (budget <= 0) return 0;
  return spent >= budget ? 100 : spent * 100 >= budget * 80 ? 80 : 0;
}

/**
 * Which budgets to alert about, and the levels to remember. A level falls again after a raised budget or a deleted
 * receipt, but not when amounts are missing (`complete` false), because the totals are then too low.
 */
export function budgetAlerts(seen: BudgetLevels, now: BudgetLevels, complete: boolean) {
  const next: BudgetLevels = {};
  const fire: string[] = [];
  for (const [k, level] of Object.entries(now)) {
    const before = seen[k] ?? 0;
    if (level > before) fire.push(k);
    next[k] = level > before || complete ? level : before;
  }
  return { next, fire };
}

/** What is left, split over the rest of `now`'s month, today included; 0 once nothing is left. Rounded down, so it never overspends. */
export function perDay(left: number, now: Date): number {
  const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1;
  return left > 0 ? Math.floor(left / days) : 0;
}
