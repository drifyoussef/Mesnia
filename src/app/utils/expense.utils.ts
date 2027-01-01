import { Settlement, SplitExpense } from '../models/expense.model';

/** Paid minus owed, per person (cents). Positive: the others owe them money. */
export function computeBalances(people: string[], expenses: SplitExpense[]): Map<string, number> {
  const balances = new Map<string, number>(people.map(id => [id, 0]));

  for (const expense of expenses) {
    const sharers = expense.splitBetween.length ? expense.splitBetween : people;
    balances.set(expense.paidBy, (balances.get(expense.paidBy) || 0) + expense.amount);

    // Split in whole cents; the leftover cents go to the first people so the total stays exact
    const share = Math.floor(expense.amount / sharers.length);
    let leftover = expense.amount - share * sharers.length;
    for (const person of sharers) {
      const owed = share + (leftover > 0 ? 1 : 0);
      if (leftover > 0) leftover--;
      balances.set(person, (balances.get(person) || 0) - owed);
    }
  }
  return balances;
}

/** A short list of transfers that settles everyone (largest debt paid to the largest credit first). */
export function computeSettlements(balances: Map<string, number>): Settlement[] {
  const entries = [...balances.entries()];
  const creditors = entries.filter(([, amount]) => amount > 0).map(([id, amount]) => ({ id, amount }));
  const debtors = entries.filter(([, amount]) => amount < 0).map(([id, amount]) => ({ id, amount: -amount }));
  creditors.sort((a, b) => b.amount - a.amount);
  debtors.sort((a, b) => b.amount - a.amount);

  const settlements: Settlement[] = [];
  let c = 0;
  let d = 0;
  while (c < creditors.length && d < debtors.length) {
    const amount = Math.min(creditors[c].amount, debtors[d].amount);
    if (amount > 0) settlements.push({ from: debtors[d].id, to: creditors[c].id, amount });
    creditors[c].amount -= amount;
    debtors[d].amount -= amount;
    if (creditors[c].amount === 0) c++;
    if (debtors[d].amount === 0) d++;
  }
  return settlements;
}

/** "12,50" or "12.5" -> 1250 cents (NaN when it is not a number) */
export function parseAmount(value: string): number {
  const amount = Number(String(value).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(amount) ? Math.round(amount * 100) : NaN;
}
