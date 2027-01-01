import { Injectable } from '@angular/core';
import { ApiService } from './api.service';
import { HouseholdService } from './household.service';
import { HouseholdExpense, HouseholdExpenseInput } from '../models/expense.model';

/** Shared expenses of the household, outside of trips (which have their own). */
@Injectable({
  providedIn: 'root'
})
export class ExpenseService {
  constructor(private api: ApiService, private householdService: HouseholdService) {}

  /** Most recent first. */
  async getExpenses(): Promise<HouseholdExpense[]> {
    const response = await this.api.getAsync<{ expenses: HouseholdExpense[] }>(await this.endpoint());
    return response.expenses || [];
  }

  async addExpense(input: HouseholdExpenseInput): Promise<HouseholdExpense> {
    return (await this.api.postAsync<{ expense: HouseholdExpense }>(await this.endpoint(), input)).expense;
  }

  async deleteExpense(expenseId: string): Promise<void> {
    await this.api.deleteAsync(`${await this.endpoint()}/${expenseId}`);
  }

  private async endpoint(): Promise<string> {
    const household = await this.householdService.getCurrentHousehold();
    if (!household) throw new Error('Rejoins ou crée un foyer pour partager des dépenses');
    return `expenses/${household.id}`;
  }
}
