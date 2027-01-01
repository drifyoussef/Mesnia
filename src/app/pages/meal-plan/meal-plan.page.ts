import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  IonHeader, IonToolbar, IonTitle, IonContent, IonButton, IonButtons, IonBackButton, IonIcon, IonSpinner,
  IonModal, AlertController, ViewWillEnter
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  add, cartOutline, checkmark, chevronBack, chevronForward, close, cloudOfflineOutline, createOutline, homeOutline,
  moonOutline, refreshOutline, remove, restaurantOutline, searchOutline, sunnyOutline
} from 'ionicons/icons';
import { Subscription } from 'rxjs';
import { MealPlanService } from '../../services/meal-plan.service';
import { RecipeService } from '../../services/recipe.service';
import { HouseholdService } from '../../services/household.service';
import { RealtimeService } from '../../services/realtime.service';
import { ToastService } from '../../services/toast.service';
import { MEAL_SLOTS, MealSlot, PlannedMeal } from '../../models/meal-plan.model';
import { Recipe } from '../../models/recipe.model';
import { MONTH_NAMES_FR, getMonday, toIsoDate } from '../../utils/date.utils';

interface PlanDay {
  iso: string;
  label: string;
  isToday: boolean;
  isPast: boolean;
  meals: { slot: MealSlot; label: string; icon: string; meal?: PlannedMeal; recipe?: Recipe }[];
}

const QUICK_LABELS = ['Restes', 'Restaurant', 'À emporter', 'Chez des amis'];
const MAX_SERVINGS = 50;
const DEFAULT_SERVINGS = 2;

/** Accents and case do not matter when searching ("pates" finds "Pâtes") */
const searchable = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

@Component({
  selector: 'app-meal-plan',
  templateUrl: './meal-plan.page.html',
  styleUrls: ['./meal-plan.page.scss'],
  standalone: true,
  imports: [
    CommonModule, FormsModule, RouterLink,
    IonHeader, IonToolbar, IonTitle, IonContent, IonButton, IonButtons, IonBackButton, IonIcon, IonSpinner, IonModal
  ]
})
export class MealPlanPage implements OnInit, OnDestroy, ViewWillEnter {
  readonly quickLabels = QUICK_LABELS;
  readonly maxServings = MAX_SERVINGS;

  state: 'loading' | 'error' | 'no-household' | 'ready' = 'loading';
  weekLabel = '';
  days: PlanDay[] = [];
  recipes: Recipe[] = [];
  /** Planned recipes from today on, and how many of them are not on the shopping list yet */
  recipesAhead = 0;
  recipesToAdd = 0;
  addingToList = false;

  // Sheet: what to eat for one meal
  formOpen = false;
  formTitle = '';
  form: { date: string; slot: MealSlot; meal?: PlannedMeal; recipe?: Recipe; label: string; servings: number } =
    { date: '', slot: 'dinner', label: '', servings: DEFAULT_SERVINGS };
  search = '';
  formError = '';
  saving = false;

  private weekStart = getMonday(new Date());
  private meals: PlannedMeal[] = [];
  private memberCount = DEFAULT_SERVINGS;
  /** Number of the last load: an older answer arriving after it is ignored */
  private loadSeq = 0;
  private subscriptions = new Subscription();

  constructor(
    private mealPlanService: MealPlanService,
    private recipeService: RecipeService,
    private householdService: HouseholdService,
    private realtime: RealtimeService,
    private toastService: ToastService,
    private alertController: AlertController,
    private router: Router
  ) {
    addIcons({
      add, cartOutline, checkmark, chevronBack, chevronForward, close, cloudOfflineOutline, createOutline, homeOutline,
      moonOutline, refreshOutline, remove, restaurantOutline, searchOutline, sunnyOutline
    });
  }

  ngOnInit() {
    this.subscriptions.add(this.realtime.changesOf('meal-plan').subscribe(() => this.load()));
  }

  ionViewWillEnter() {
    this.load();
  }

  ngOnDestroy() {
    this.subscriptions.unsubscribe();
  }

  async load() {
    const seq = ++this.loadSeq;
    // Already on screen: refreshed silently
    if (this.state !== 'ready') this.state = 'loading';
    const household = await this.householdService.getCurrentHousehold();
    if (seq !== this.loadSeq) return;
    if (!household) {
      this.state = this.householdService.loadState === 'error' ? 'error' : 'no-household';
      return;
    }
    this.memberCount = household.members.length;

    try {
      const [meals, recipes] = await Promise.all([
        this.mealPlanService.getMeals(this.dayIso(0), this.dayIso(6)),
        this.recipeService.getRecipes(household.id)
      ]);
      if (seq !== this.loadSeq) return;
      this.meals = meals;
      this.recipes = recipes;
      this.buildWeek();
      this.state = 'ready';
    } catch (error) {
      if (seq !== this.loadSeq) return;
      console.error('Error loading the meal plan:', error);
      if (this.state === 'ready') this.toastService.error('Impossible de charger les repas. Vérifie ta connexion.');
      else this.state = 'error';
    }
  }

  // ---------- Week ----------

  private dayOf(index: number): Date {
    const date = new Date(this.weekStart);
    date.setDate(date.getDate() + index);
    return date;
  }

  private dayIso(index: number): string {
    return toIsoDate(this.dayOf(index));
  }

  private buildWeek() {
    const today = toIsoDate(new Date());
    this.weekLabel = this.formatWeek();
    const days = Array.from({ length: 7 }, (_, index) => {
      const iso = this.dayIso(index);
      return {
        iso,
        label: this.dayOf(index).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric' }),
        isToday: iso === today,
        isPast: iso < today,
        meals: MEAL_SLOTS.map(({ value, label, icon }) => {
          const meal = this.meals.find(m => m.date === iso && m.slot === value);
          return { slot: value, label, icon, meal, recipe: this.recipes.find(recipe => recipe.id === meal?.recipeId) };
        })
      };
    });
    // This week opens on today: a past day only stays if something was planned
    const isThisWeek = days.some(day => day.isToday);
    this.days = days.filter(day => !isThisWeek || !day.isPast || day.meals.some(({ meal }) => meal));

    const ahead = this.meals.filter(meal => meal.date >= today && this.recipes.some(recipe => recipe.id === meal.recipeId));
    this.recipesAhead = ahead.length;
    this.recipesToAdd = ahead.filter(meal => !meal.addedToListAt).length;
  }

  /** "4 – 10 janvier", "28 décembre – 3 janvier" */
  private formatWeek(): string {
    const start = this.dayOf(0);
    const end = this.dayOf(6);
    const month = (date: Date) => MONTH_NAMES_FR[date.getMonth()].toLowerCase();
    const startMonth = start.getMonth() === end.getMonth() ? '' : ` ${month(start)}`;
    return `${start.getDate()}${startMonth} – ${end.getDate()} ${month(end)}`;
  }

  shiftWeek(weeks: number) {
    this.weekStart = this.dayOf(weeks * 7);
    // The days change right away, their meals follow
    this.meals = [];
    this.buildWeek();
    this.load();
  }

  // ---------- Choosing a meal ----------

  openForm(day: PlanDay, slot: PlanDay['meals'][number]) {
    this.formTitle = `${day.label} · ${slot.label.toLowerCase()}`;
    this.form = {
      date: day.iso,
      slot: slot.slot,
      meal: slot.meal,
      recipe: slot.recipe,
      label: slot.meal?.label || '',
      servings: slot.meal?.servings || slot.recipe?.servings || this.memberCount
    };
    this.search = '';
    this.formError = '';
    this.formOpen = true;
  }

  get matchingRecipes(): Recipe[] {
    const words = searchable(this.search).split(/\s+/).filter(Boolean);
    return this.recipes.filter(recipe => {
      const text = searchable([recipe.title, ...(recipe.tags || [])].join(' '));
      return words.every(word => text.includes(word));
    });
  }

  chooseRecipe(recipe: Recipe) {
    this.form.recipe = recipe;
    this.form.label = '';
    this.form.servings = recipe.servings || this.memberCount;
    this.formError = '';
  }

  /** Free text and recipe exclude each other. */
  chooseLabel(label: string) {
    this.form.label = label;
    this.form.recipe = undefined;
    this.formError = '';
  }

  changeServings(step: 1 | -1) {
    this.form.servings = Math.max(1, Math.min(MAX_SERVINGS, this.form.servings + step));
  }

  async save() {
    if (this.saving) return;
    const { date, slot, recipe } = this.form;
    const label = this.form.label.trim();
    if (!recipe && !label) {
      this.formError = 'Choisis une recette ou écris ce qui est prévu';
      return;
    }
    await this.change(async () => {
      const saved = await this.mealPlanService.setMeal(
        recipe ? { date, slot, recipeId: recipe.id, servings: this.form.servings } : { date, slot, label }
      );
      this.meals = [...this.meals.filter(meal => meal.date !== date || meal.slot !== slot), saved];
    });
  }

  async removeMeal() {
    const meal = this.form.meal;
    if (!meal || this.saving) return;
    await this.change(async () => {
      await this.mealPlanService.removeMeal(meal.id);
      this.meals = this.meals.filter(m => m.id !== meal.id);
    });
  }

  private async change(call: () => Promise<void>) {
    this.saving = true;
    try {
      await call();
      this.loadSeq++; // a load started before this change would bring the old meal back
      this.buildWeek();
      this.formOpen = false;
    } catch (error) {
      console.error('Error changing a planned meal:', error);
      this.formError = (error as Error).message || "Impossible d'enregistrer ce repas";
    } finally {
      this.saving = false;
    }
  }

  openRecipe(recipe: Recipe) {
    this.formOpen = false;
    this.router.navigate(['/tabs/library/recipe', recipe.id]);
  }

  // ---------- Shopping list ----------

  /** Sends the meals of the displayed week to the shopping list, from today on. */
  async addToList() {
    if (this.addingToList) return;
    const today = toIsoDate(new Date());
    const from = this.dayIso(0) > today ? this.dayIso(0) : today;
    const again = this.recipesToAdd === 0;
    if (again && !(await this.confirmAgain())) return;

    this.addingToList = true;
    try {
      const { addedRecipes } = await this.mealPlanService.addToShoppingList(from, this.dayIso(6), again);
      this.toastService.success(addedRecipes > 0
        ? `Ingrédients de ${addedRecipes} repas ajoutés aux courses`
        : 'Ces repas sont déjà dans la liste de courses');
      await this.load();
    } catch (error) {
      console.error('Error adding the week to the shopping list:', error);
      this.toastService.error((error as Error).message || "Impossible d'ajouter les ingrédients");
    } finally {
      this.addingToList = false;
    }
  }

  private async confirmAgain(): Promise<boolean> {
    const alert = await this.alertController.create({
      header: 'Ajouter encore ?',
      message: 'Les ingrédients de ces repas ont déjà été ajoutés. Les quantités encore dans la liste seront doublées.',
      buttons: [
        { text: 'Annuler', role: 'cancel' },
        { text: 'Ajouter', role: 'confirm' }
      ]
    });
    await alert.present();
    return (await alert.onDidDismiss()).role === 'confirm';
  }
}
