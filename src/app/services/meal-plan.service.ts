import { Injectable } from '@angular/core';
import { ApiService } from './api.service';
import { HouseholdService } from './household.service';
import { ShoppingListService } from './shopping-list.service';
import { PlannedMeal, PlannedMealInput } from '../models/meal-plan.model';

export interface PlanToListResult {
  /** Meals whose ingredients were just added */
  addedRecipes: number;
  /** Meals skipped because their ingredients had been added before */
  alreadyAdded: number;
}

/** Meals planned day by day, stored on the server and shared by every member. */
@Injectable({
  providedIn: 'root'
})
export class MealPlanService {
  constructor(
    private api: ApiService,
    private householdService: HouseholdService,
    private shoppingService: ShoppingListService
  ) {}

  /** Meals from one day to another, both included (YYYY-MM-DD). */
  async getMeals(from: string, to: string): Promise<PlannedMeal[]> {
    const response = await this.api.getAsync<{ entries: PlannedMeal[] }>(await this.endpoint(), { from, to });
    return response.entries || [];
  }

  /** Replaces whatever was planned for that day and meal. */
  async setMeal(input: PlannedMealInput): Promise<PlannedMeal> {
    return (await this.api.putAsync<{ entry: PlannedMeal }>(await this.endpoint(), input)).entry;
  }

  async removeMeal(mealId: string): Promise<void> {
    await this.api.deleteAsync(`${await this.endpoint()}/${mealId}`);
  }

  /** Sends the ingredients of the planned recipes to the shopping list. `again` adds them even if they were already. */
  async addToShoppingList(from: string, to: string, again = false): Promise<PlanToListResult> {
    const result = await this.api.postAsync<PlanToListResult>(`${await this.endpoint()}/shopping`, { from, to, again });
    if (result.addedRecipes > 0) this.shoppingService.reload();
    return result;
  }

  private async endpoint(): Promise<string> {
    const household = await this.householdService.getCurrentHousehold();
    if (!household) throw new Error('Rejoins ou crée un foyer pour planifier les repas');
    return `meal-plans/${household.id}`;
  }
}
