import { computeBalances, computeSettlements, parseAmount } from './expense.utils';

describe('expense.utils', () => {
  it('splits to the cent, the total of the balances staying at zero', () => {
    const balances = computeBalances(['a', 'b', 'c'], [{ amount: 1000, paidBy: 'a', splitBetween: ['a', 'b', 'c'] }]);
    expect([...balances.values()]).toEqual([666, -333, -333]);
  });

  it('a repayment brings both people back to zero', () => {
    const expenses = [{ amount: 4250, paidBy: 'a', splitBetween: ['a', 'b'] }];
    const [debt] = computeSettlements(computeBalances(['a', 'b'], expenses));
    expect(debt).toEqual({ from: 'b', to: 'a', amount: 2125 });

    const after = computeBalances(['a', 'b'], [...expenses, { amount: debt.amount, paidBy: debt.from, splitBetween: [debt.to] }]);
    expect(computeSettlements(after)).toEqual([]);
  });

  it('keeps someone who left the household in the accounts', () => {
    const balances = computeBalances(['a'], [{ amount: 1000, paidBy: 'a', splitBetween: ['a', 'gone'] }]);
    expect(computeSettlements(balances)).toEqual([{ from: 'gone', to: 'a', amount: 500 }]);
  });

  it('reads amounts typed with a comma or a dot', () => {
    expect(parseAmount('12,50')).toBe(1250);
    expect(parseAmount('1 200.5')).toBe(120050);
    expect(parseAmount('abc')).toBeNaN();
  });
});
