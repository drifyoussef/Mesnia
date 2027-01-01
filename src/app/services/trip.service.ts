import { Injectable } from '@angular/core';
import { ApiService } from './api.service';
import { HouseholdService } from './household.service';
import { Settlement } from '../models/expense.model';
import { computeBalances, computeSettlements } from '../utils/expense.utils';
import { Trip, TripActivity, TripExpense, TripInput } from '../models/trip.model';

/** Household trips, stored on the server and shared by every member. */
@Injectable({
  providedIn: 'root'
})
export class TripService {
  constructor(private api: ApiService, private householdService: HouseholdService) {}

  async getTrips(): Promise<Trip[]> {
    const householdId = await this.householdId();
    const response = await this.api.getAsync<{ trips: Trip[] }>(`trips/${householdId}`);
    return response.trips || [];
  }

  async getTrip(tripId: string): Promise<Trip> {
    const householdId = await this.householdId();
    return (await this.api.getAsync<{ trip: Trip }>(`trips/${householdId}/${tripId}`)).trip;
  }

  async createTrip(input: TripInput): Promise<Trip> {
    return this.call('post', '', input);
  }

  async updateTrip(tripId: string, input: TripInput): Promise<Trip> {
    return this.call('put', `/${tripId}`, input);
  }

  async deleteTrip(tripId: string): Promise<void> {
    const householdId = await this.householdId();
    await this.api.deleteAsync(`trips/${householdId}/${tripId}`);
  }

  // Packing list
  addPackingItem(tripId: string, label: string, assignedTo?: string): Promise<Trip> {
    return this.call('post', `/${tripId}/packing`, { label, assignedTo });
  }

  togglePackingItem(tripId: string, itemId: string, checked: boolean): Promise<Trip> {
    return this.call('patch', `/${tripId}/packing/${itemId}`, { checked });
  }

  deletePackingItem(tripId: string, itemId: string): Promise<Trip> {
    return this.call('delete', `/${tripId}/packing/${itemId}`);
  }

  // Program
  addActivity(tripId: string, activity: Omit<TripActivity, 'id'>): Promise<Trip> {
    return this.call('post', `/${tripId}/activities`, activity);
  }

  updateActivity(tripId: string, activityId: string, activity: Omit<TripActivity, 'id'>): Promise<Trip> {
    return this.call('put', `/${tripId}/activities/${activityId}`, activity);
  }

  deleteActivity(tripId: string, activityId: string): Promise<Trip> {
    return this.call('delete', `/${tripId}/activities/${activityId}`);
  }

  // Budget (cents; null removes it)
  setBudget(tripId: string, budget: number | null): Promise<Trip> {
    return this.call('put', `/${tripId}/budget`, { budget });
  }

  // Expenses
  addExpense(tripId: string, expense: Omit<TripExpense, 'id' | 'createdBy'>): Promise<Trip> {
    return this.call('post', `/${tripId}/expenses`, expense);
  }

  deleteExpense(tripId: string, expenseId: string): Promise<Trip> {
    return this.call('delete', `/${tripId}/expenses/${expenseId}`);
  }

  // ---------- Money ----------

  /** Paid minus owed, per participant (cents). Positive: the others owe them money. */
  balances(trip: Trip): Map<string, number> {
    return computeBalances(trip.participants, trip.expenses);
  }

  /** The transfers that settle everyone. */
  settlements(trip: Trip): Settlement[] {
    return computeSettlements(this.balances(trip));
  }

  total(trip: Trip): number {
    return trip.expenses.reduce((sum, expense) => sum + expense.amount, 0);
  }

  // ---------- Helpers ----------

  private async householdId(): Promise<string> {
    const household = await this.householdService.getCurrentHousehold();
    if (!household) throw new Error('Rejoins ou crée un foyer pour préparer un voyage');
    return household.id;
  }

  private async call(method: 'post' | 'put' | 'patch' | 'delete', path: string, body: unknown = {}): Promise<Trip> {
    const endpoint = `trips/${await this.householdId()}${path}`;
    let response: { trip: Trip };
    switch (method) {
      case 'post': response = await this.api.postAsync(endpoint, body); break;
      case 'put': response = await this.api.putAsync(endpoint, body); break;
      case 'patch': response = await this.api.patchAsync(endpoint, body); break;
      case 'delete': response = await this.api.deleteAsync(endpoint); break;
    }
    return response.trip;
  }
}
