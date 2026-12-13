/** Highest alert threshold reached: 80 or 100 percent of the budget, or 0. */
export function budgetLevel(spent: number, budget: number): 0 | 80 | 100 {
  if (budget <= 0) return 0;
  return spent >= budget ? 100 : spent * 100 >= budget * 80 ? 80 : 0;
}
