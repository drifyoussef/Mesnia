const express = require('express');
const router = express.Router();
const { getDB } = require('../config/database');
const { ObjectId } = require('mongodb');
const { authenticateUser } = require('../middleware/auth.middleware');
const { requireHouseholdMember } = require('../middleware/household.middleware');
const { notify } = require('../services/notify');
const { publish } = require('../services/realtime');
const { todayIso } = require('../utils/dates');
const { handle } = require('../utils/handle');

// Shared household expenses ("who owes whom" is computed by the app, like for trips).
// { householdId, kind: 'expense' | 'repayment', label, amount (cents), paidBy, splitBetween: [userId],
//   date: "YYYY-MM-DD", createdBy, createdAt }
// A repayment is money handed from one person to another: paidBy gives it, splitBetween holds the
// single person who receives it. The balances then work out with the same formula.

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_EXPENSES = 5000;
const MAX_AMOUNT_CENTS = 100000000; // 1 000 000 €

router.use(authenticateUser);
router.use('/:householdId', requireHouseholdMember);

const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

const formatEuros = cents => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(cents / 100);

function toClient(expense) {
  const { _id, householdId, ...rest } = expense;
  return { ...rest, id: _id.toString(), householdId: householdId.toString() };
}

/** Current members, plus those who left but still appear in the accounts (a debt can still be repaid). */
async function peopleOf(req) {
  const expenses = getDB().collection('expenses');
  const [payers, sharers] = await Promise.all([
    expenses.distinct('paidBy', { householdId: req.householdId }),
    expenses.distinct('splitBetween', { householdId: req.householdId })
  ]);
  return new Set([...req.memberIds, ...payers, ...sharers]);
}

async function readExpense(req) {
  const body = req.body || {};
  const amount = Math.round(Number(body.amount));
  if (!Number.isInteger(amount) || amount <= 0 || amount > MAX_AMOUNT_CENTS) return { error: 'Montant invalide' };
  const date = DATE_PATTERN.test(body.date || '') ? body.date : todayIso();
  const asked = Array.isArray(body.splitBetween) ? [...new Set(body.splitBetween)] : null;

  if (body.kind === 'repayment') {
    const people = await peopleOf(req);
    const [to] = asked || [];
    if (!people.has(body.paidBy) || asked?.length !== 1 || !people.has(to) || to === body.paidBy) {
      return { error: 'Indique qui rembourse qui' };
    }
    return { expense: { kind: 'repayment', label: 'Remboursement', amount, paidBy: body.paidBy, splitBetween: [to], date } };
  }

  const label = text(body.label, 100);
  if (!label) return { error: 'À quoi correspond cette dépense ?' };
  if (!req.memberIds.includes(body.paidBy)) return { error: 'Qui a payé ?' };
  const splitBetween = asked ? asked.filter(id => req.memberIds.includes(id)) : req.memberIds;
  if (splitBetween.length === 0) return { error: 'Partage la dépense avec au moins une personne' };
  return { expense: { kind: 'expense', label, amount, paidBy: body.paidBy, splitBetween, date } };
}

router.get('/:householdId', handle('expenses', async (req, res) => {
  const expenses = await getDB().collection('expenses')
    .find({ householdId: req.householdId })
    .sort({ date: -1, createdAt: -1 })
    .toArray();
  res.json({ expenses: expenses.map(toClient) });
}));

router.post('/:householdId', handle('expenses', async (req, res) => {
  const { expense, error } = await readExpense(req);
  if (error) return res.status(400).json({ error });
  if (await getDB().collection('expenses').countDocuments({ householdId: req.householdId }) >= MAX_EXPENSES) {
    return res.status(400).json({ error: 'Trop de dépenses : supprime les plus anciennes' });
  }

  const doc = { ...expense, householdId: req.householdId, createdBy: req.user.uid, createdAt: new Date() };
  doc._id = (await getDB().collection('expenses').insertOne(doc)).insertedId;

  publish(req.householdId, 'expenses', req.user.uid);
  const author = req.currentUser.displayName || 'Un membre';
  void notify({
    userIds: [doc.paidBy, ...doc.splitBetween].filter(id => req.memberIds.includes(id)),
    excludeUserId: req.user.uid,
    type: 'expenses',
    title: doc.kind === 'repayment' ? 'Remboursement' : 'Nouvelle dépense',
    body: doc.kind === 'repayment'
      ? `${author} a noté un remboursement de ${formatEuros(doc.amount)}`
      : `${author} a ajouté « ${doc.label} » · ${formatEuros(doc.amount)}`,
    route: '/tabs/expenses'
  });
  res.status(201).json({ expense: toClient(doc) });
}));

router.delete('/:householdId/:expenseId', handle('expenses', async (req, res) => {
  const { expenseId } = req.params;
  const result = ObjectId.isValid(expenseId)
    ? await getDB().collection('expenses').deleteOne({ _id: new ObjectId(expenseId), householdId: req.householdId })
    : { deletedCount: 0 };
  if (result.deletedCount === 0) return res.status(404).json({ error: 'Dépense introuvable' });
  publish(req.householdId, 'expenses', req.user.uid);
  res.json({ message: 'Dépense supprimée' });
}));

module.exports = router;
