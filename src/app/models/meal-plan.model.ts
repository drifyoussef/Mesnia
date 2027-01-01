export type MealSlot = 'lunch' | 'dinner';

export const MEAL_SLOTS: { value: MealSlot; label: string; icon: string }[] = [
  { value: 'lunch', label: 'Midi', icon: 'sunny-outline' },
  { value: 'dinner', label: 'Soir', icon: 'moon-outline' },
];

/** What is planned for one meal: a recipe of the household, or free text ("Restes"). */
export interface PlannedMeal {
  id: string;
  householdId: string;
  date: string; // YYYY-MM-DD
  slot: MealSlot;
  recipeId?: string;
  label?: string;
  servings?: number;
  /** Set once its ingredients were sent to the shopping list */
  addedToListAt?: string;
  createdBy: string;
  updatedAt: string;
}

export interface PlannedMealInput {
  date: string;
  slot: MealSlot;
  recipeId?: string;
  label?: string;
  servings?: number;
}
