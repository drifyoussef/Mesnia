import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  IonHeader, IonToolbar, IonTitle, IonContent, IonButton, IonButtons, IonBackButton, IonIcon, IonSpinner,
  IonModal, AlertController, ViewWillEnter
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  add, cashOutline, checkmark, chevronForward, close, cloudOfflineOutline, homeOutline, refreshOutline,
  swapHorizontalOutline, walletOutline
} from 'ionicons/icons';
import { Subscription } from 'rxjs';
import { ExpenseService } from '../../services/expense.service';
import { HouseholdService } from '../../services/household.service';
import { AuthService } from '../../services/auth.service';
import { RealtimeService } from '../../services/realtime.service';
import { ToastService } from '../../services/toast.service';
import { HouseholdExpense, HouseholdExpenseInput, PersonBalance, Settlement } from '../../models/expense.model';
import { HouseholdMember } from '../../models/user.model';
import { MemberAvatarComponent } from '../../components/member-avatar.component';
import { computeBalances, computeSettlements, parseAmount } from '../../utils/expense.utils';
import { MONTH_NAMES_FR, toIsoDate } from '../../utils/date.utils';
import { formatEuros, parseIsoDate } from '../trips/trip.utils';

interface MonthGroup {
  key: string; // YYYY-MM
  label: string;
  /** Money spent, repayments left out (cents) */
  total: number;
  expenses: HouseholdExpense[];
}

const MONTHS_SHOWN = 3;

@Component({
  selector: 'app-expenses',
  templateUrl: './expenses.page.html',
  styleUrls: ['./expenses.page.scss'],
  standalone: true,
  imports: [
    CommonModule, FormsModule, RouterLink, MemberAvatarComponent,
    IonHeader, IonToolbar, IonTitle, IonContent, IonButton, IonButtons, IonBackButton, IonIcon, IonSpinner, IonModal
  ]
})
export class ExpensesPage implements OnInit, OnDestroy, ViewWillEnter {
  readonly formatEuros = formatEuros;

  state: 'loading' | 'error' | 'no-household' | 'ready' = 'loading';
  members: HouseholdMember[] = [];
  currentUserId: string | null = null;

  // Worked out from the expenses each time they change
  months: MonthGroup[] = [];
  thisMonthTotal = 0;
  balances: PersonBalance[] = [];
  settlements: Settlement[] = [];
  monthsShown = MONTHS_SHOWN;

  formOpen = false;
  form = { label: '', amount: '', paidBy: '', splitBetween: new Set<string>(), date: '' };
  formError = '';
  saving = false;

  private expenses: HouseholdExpense[] = [];
  private subscriptions = new Subscription();

  constructor(
    private expenseService: ExpenseService,
    private householdService: HouseholdService,
    private authService: AuthService,
    private realtime: RealtimeService,
    private toastService: ToastService,
    private alertController: AlertController
  ) {
    addIcons({
      add, cashOutline, checkmark, chevronForward, close, cloudOfflineOutline, homeOutline, refreshOutline,
      swapHorizontalOutline, walletOutline
    });
  }

  ngOnInit() {
    this.subscriptions.add(this.householdService.currentHousehold$.subscribe(household => {
      this.members = household?.members || [];
      this.compute();
    }));
    this.subscriptions.add(this.authService.currentUser$.subscribe(user => this.currentUserId = user?.id || null));
    this.subscriptions.add(this.realtime.changesOf('expenses').subscribe(() => this.load()));
  }

  ionViewWillEnter() {
    this.load();
  }

  ngOnDestroy() {
    this.subscriptions.unsubscribe();
  }

  async load() {
    // Already on screen: refreshed silently
    if (this.state !== 'ready') this.state = 'loading';
    const household = await this.householdService.getCurrentHousehold();
    if (!household) {
      this.state = this.householdService.loadState === 'error' ? 'error' : 'no-household';
      return;
    }
    try {
      this.expenses = await this.expenseService.getExpenses();
      this.compute();
      this.state = 'ready';
    } catch (error) {
      console.error('Error loading expenses:', error);
      if (this.state !== 'ready') this.state = 'error';
    }
  }

  // ---------- People ----------

  member(userId: string): HouseholdMember | undefined {
    return this.members.find(member => member.userId === userId);
  }

  isMe(userId: string): boolean {
    return userId === this.currentUserId;
  }

  nameOf(userId: string): string {
    return this.isMe(userId) ? 'Vous' : this.member(userId)?.displayName || 'Ancien membre';
  }

  /** In the middle of a sentence: "payé par vous" */
  nameInText(userId: string): string {
    return this.isMe(userId) ? 'vous' : this.nameOf(userId);
  }

  // ---------- Money ----------

  private compute() {
    const memberIds = this.members.map(member => member.userId);
    const spending = this.expenses.filter(expense => expense.kind === 'expense');

    const all = computeBalances(memberIds, this.expenses);
    const withoutRepayments = computeBalances(memberIds, spending);
    this.settlements = computeSettlements(all);
    this.balances = [...all.entries()]
      .map(([userId, balance]) => {
        const paid = spending.filter(e => e.paidBy === userId).reduce((sum, e) => sum + e.amount, 0);
        return { userId, paid, share: paid - (withoutRepayments.get(userId) || 0), balance };
      })
      // Someone who left only matters while there is something to settle
      .filter(person => memberIds.includes(person.userId) || person.balance !== 0);

    const groups = new Map<string, MonthGroup>();
    for (const expense of this.expenses) {
      const key = expense.date.slice(0, 7);
      if (!groups.has(key)) {
        const [year, month] = key.split('-').map(Number);
        groups.set(key, { key, label: `${MONTH_NAMES_FR[month - 1]} ${year}`, total: 0, expenses: [] });
      }
      const group = groups.get(key)!;
      group.expenses.push(expense);
      if (expense.kind === 'expense') group.total += expense.amount;
    }
    this.months = [...groups.values()].sort((a, b) => b.key.localeCompare(a.key));
    this.thisMonthTotal = groups.get(toIsoDate(new Date()).slice(0, 7))?.total || 0;
  }

  formatDay(iso: string): string {
    return parseIsoDate(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  }

  // ---------- Actions ----------

  openForm() {
    this.form = {
      label: '',
      amount: '',
      paidBy: this.member(this.currentUserId || '')?.userId || this.members[0]?.userId || '',
      splitBetween: new Set(this.members.map(member => member.userId)),
      date: toIsoDate(new Date())
    };
    this.formError = '';
    this.formOpen = true;
  }

  toggleSplit(userId: string) {
    const split = this.form.splitBetween;
    if (!split.has(userId)) split.add(userId);
    else if (split.size > 1) split.delete(userId);
  }

  get perPerson(): string {
    const cents = parseAmount(this.form.amount);
    return cents > 0 && this.form.splitBetween.size > 1 ? formatEuros(Math.ceil(cents / this.form.splitBetween.size)) : '';
  }

  async save() {
    if (this.saving) return;
    const amount = parseAmount(this.form.amount);
    if (!this.form.label.trim()) {
      this.formError = 'À quoi correspond cette dépense ?';
      return;
    }
    if (!(amount > 0)) {
      this.formError = 'Indique un montant';
      return;
    }
    const error = await this.add({
      kind: 'expense',
      label: this.form.label.trim(),
      amount,
      paidBy: this.form.paidBy,
      splitBetween: [...this.form.splitBetween],
      date: this.form.date
    });
    if (error) {
      this.formError = error;
    } else {
      this.formOpen = false;
      this.toastService.success('Dépense ajoutée');
    }
  }

  /** "Bob paid Alice back": the amount can be lowered for a partial repayment. */
  async settle(settlement: Settlement) {
    const alert = await this.alertController.create({
      header: 'Noter un remboursement',
      message: `De ${this.nameInText(settlement.from)} à ${this.nameInText(settlement.to)}, en euros :`,
      inputs: [{
        name: 'amount',
        type: 'text',
        value: (settlement.amount / 100).toFixed(2).replace('.', ','),
        attributes: { inputmode: 'decimal', 'aria-label': 'Montant en euros' }
      }],
      buttons: [
        { text: 'Annuler', role: 'cancel' },
        { text: 'Enregistrer', role: 'confirm' }
      ]
    });
    await alert.present();
    const { role, data } = await alert.onDidDismiss();
    if (role !== 'confirm') return;

    const amount = parseAmount(data?.values?.amount ?? '');
    if (!(amount > 0)) {
      this.toastService.error('Montant invalide');
      return;
    }
    const error = await this.add({
      kind: 'repayment', amount, paidBy: settlement.from, splitBetween: [settlement.to], date: toIsoDate(new Date())
    });
    if (error) this.toastService.error(error);
    else this.toastService.success('Remboursement enregistré');
  }

  async remove(expense: HouseholdExpense) {
    const alert = await this.alertController.create({
      header: expense.kind === 'repayment' ? 'Supprimer ce remboursement ?' : 'Supprimer cette dépense ?',
      message: `${expense.label} · ${formatEuros(expense.amount)}`,
      buttons: [
        { text: 'Annuler', role: 'cancel' },
        { text: 'Supprimer', role: 'destructive' }
      ]
    });
    await alert.present();
    if ((await alert.onDidDismiss()).role !== 'destructive') return;

    try {
      await this.expenseService.deleteExpense(expense.id);
      this.expenses = this.expenses.filter(e => e.id !== expense.id);
      this.compute();
    } catch (error) {
      console.error('Error deleting expense:', error);
      this.toastService.error((error as Error).message || 'Impossible de supprimer cette dépense');
    }
  }

  /** Returns the error message, or null when it worked. */
  private async add(input: HouseholdExpenseInput): Promise<string | null> {
    this.saving = true;
    try {
      const expense = await this.expenseService.addExpense(input);
      this.expenses = [expense, ...this.expenses].sort((a, b) => b.date.localeCompare(a.date));
      this.compute();
      return null;
    } catch (error) {
      console.error('Error adding expense:', error);
      return (error as Error).message || "Impossible d'enregistrer";
    } finally {
      this.saving = false;
    }
  }
}
