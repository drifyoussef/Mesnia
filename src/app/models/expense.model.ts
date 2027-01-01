/** The part of an expense the balances need, shared by trips and household expenses. */
export interface SplitExpense {
  /** In cents, to avoid rounding errors when splitting */
  amount: number;
  paidBy: string;
  splitBetween: string[];
}

export interface HouseholdExpense extends SplitExpense {
  id: string;
  householdId: string;
  /** repayment: paidBy gave the amount to the single person in splitBetween */
  kind: 'expense' | 'repayment';
  label: string;
  date: string; // YYYY-MM-DD
  createdBy: string;
  createdAt: string;
}

export interface HouseholdExpenseInput extends SplitExpense {
  kind: 'expense' | 'repayment';
  label?: string;
  date: string;
}

/** "Alice owes Bob 12,50 €" */
export interface Settlement {
  from: string;
  to: string;
  amount: number; // cents
}

export interface PersonBalance {
  userId: string;
  paid: number;
  share: number;
  /** Positive: the others owe them money */
  balance: number;
}
