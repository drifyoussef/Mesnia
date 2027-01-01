import { Component, OnDestroy, OnInit, ChangeDetectionStrategy, ChangeDetectorRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import {
  IonHeader, IonToolbar, IonTitle, IonContent, IonButton, IonButtons, IonIcon, IonSpinner, AlertController, ModalController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  close, restaurantOutline, timeOutline, flameOutline, heart, alertCircleOutline, refreshOutline,
  chevronForward, heartDislikeOutline, hourglassOutline, moonOutline, checkmark
} from 'ionicons/icons';
import { Subscription } from 'rxjs';
import { MealPlanService } from '../../services/meal-plan.service';
import { RealtimeService } from '../../services/realtime.service';
import { SwipeService } from '../../services/swipe.service';
import { ToastService } from '../../services/toast.service';
import { SwipeSession } from '../../models/swipe.model';
import { RecipeService } from '../../services/recipe.service';
import { HouseholdService } from '../../services/household.service';
import { Recipe } from '../../models/recipe.model';

type Direction = 'left' | 'right';

const DIFFICULTY_LABELS: Record<NonNullable<Recipe['difficulty']>, string> = {
  easy: 'Facile',
  medium: 'Moyen',
  hard: 'Difficile',
};

/** How far (px) the card must be dragged before letting go counts as a swipe. */
const SWIPE_THRESHOLD = 110;
/**
 * Button / keyboard swipes first lean the card this far (full MIAM / BOF stamp) for
 * NUDGE_MS, so the decision can be read before the card leaves.
 * NUDGE_MS must cover the .swipe-card transform transition in the stylesheet.
 */
const NUDGE_PX = SWIPE_THRESHOLD;
const NUDGE_MS = 300;
/** Must match the .leaving transform transition duration in the stylesheet. */
const FLY_OUT_MS = 550;
const MAX_CARD_TAGS = 3;
const MAX_HISTORY = 5;

/**
 * "What do we eat tonight?": every member swipes the same recipes on their own phone, and it is
 * a match as soon as everyone liked the same one. The session lives on the server.
 */
@Component({
  selector: 'app-swipe',
  templateUrl: './swipe.page.html',
  styleUrls: ['./swipe.page.scss'],
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    IonHeader, IonToolbar, IonTitle, IonContent, IonButton, IonButtons, IonIcon, IonSpinner
  ]
})
export class SwipePage implements OnInit, OnDestroy {
  readonly maxCardTags = MAX_CARD_TAGS;

  loading = true;
  errorMessage: string | null = null;
  householdId: string | null = null;

  session: SwipeSession | null = null;
  currentRecipes: Recipe[] = [];
  likedRecipes: Recipe[] = [];
  total = 0;
  history: { date: string; recipe: Recipe }[] = [];
  /** Tonight's dinner: being saved, or saved */
  planning: 'no' | 'saving' | 'done' = 'no';

  private recipes = new Map<string, Recipe>();
  /** Votes of this round, including those the server has not confirmed yet */
  private votes: Record<string, boolean> = {};
  /** The card flying away: already voted, but still on screen */
  private leavingId: string | null = null;
  private subscription?: Subscription;

  // Drag state of the top card
  dragX = 0;
  dragY = 0;
  dragging = false;
  leaving: Direction | null = null;
  /** A button swipe is showing its stamp before the card leaves. */
  private deciding = false;
  private pointerStart: { x: number; y: number } | null = null;

  constructor(
    private recipeService: RecipeService,
    private householdService: HouseholdService,
    private swipeService: SwipeService,
    private mealPlanService: MealPlanService,
    private realtime: RealtimeService,
    private toastService: ToastService,
    private router: Router,
    private modalController: ModalController,
    private alertController: AlertController,
    private cdr: ChangeDetectorRef
  ) {
    addIcons({
      close, restaurantOutline, timeOutline, flameOutline, heart, alertCircleOutline, refreshOutline,
      chevronForward, heartDislikeOutline, hourglassOutline, moonOutline, checkmark
    });
  }

  async ngOnInit() {
    try {
      const household = await this.householdService.getCurrentHousehold();
      if (!household) {
        this.errorMessage = this.householdService.loadState === 'error'
          ? 'Impossible de charger ton foyer. Vérifie ta connexion et réessaie.'
          : 'Rejoins ou crée un foyer pour choisir vos repas ensemble.';
        return;
      }

      this.householdId = household.id;
      // Someone else voted, finished or started over
      this.subscription = this.realtime.changesOf('swipe').subscribe(() => this.refreshSession());
      await this.load(household.id);
    } catch (error) {
      console.error('Error loading the swipe session:', error);
      this.errorMessage = (error as Error).message || 'Erreur lors du chargement';
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }

  ngOnDestroy() {
    this.subscription?.unsubscribe();
  }

  private async load(householdId: string) {
    const [session, recipes, history] = await Promise.all([
      this.swipeService.getSession(householdId),
      this.recipeService.getRecipes(householdId),
      // Nice to have: the session works without it
      this.swipeService.getHistory(householdId).catch(() => [])
    ]);
    this.recipes = new Map(recipes.map(recipe => [recipe.id, recipe]));
    this.history = history
      .filter(match => match.date !== session.date && this.recipes.has(match.recipeId))
      .slice(0, MAX_HISTORY)
      .map(match => ({ date: match.date, recipe: this.recipes.get(match.recipeId)! }));
    this.applySession(session);
    if (this.total === 0 && !this.matchedRecipe) {
      this.errorMessage = 'Aucune recette disponible. Ajoute des recettes pour commencer.';
    }
  }

  private async refreshSession() {
    // Still on the first load, which brings the same data
    if (!this.householdId || !this.session) return;
    try {
      const session = await this.swipeService.getSession(this.householdId);
      // Recipes added since the page opened can come up in a new round
      if (session.recipeIds.some(id => !this.recipes.has(id))) {
        const recipes = await this.recipeService.getRecipes(this.householdId);
        this.recipes = new Map(recipes.map(recipe => [recipe.id, recipe]));
      }
      this.applySession(session);
    } catch (error) {
      console.error('Error refreshing the swipe session:', error);
    }
  }

  private applySession(session: SwipeSession) {
    const current = this.session;
    if (current && current.date === session.date) {
      // Answers can arrive out of order: never go back to an earlier state
      if (session.round < current.round) return;
      if (session.round === current.round && current.status === 'matched' && session.status === 'active') return;
    }
    const sameRound = current?.id === session.id && current.round === session.round;
    this.votes = sameRound ? { ...session.myVotes, ...this.votes } : { ...session.myVotes };
    if (!sameRound) this.planning = 'no';
    this.session = session;
    this.updateCards();
  }

  private updateCards() {
    const ids = (this.session?.recipeIds || []).filter(id => this.recipes.has(id));
    const toRecipe = (id: string) => this.recipes.get(id)!;
    this.total = ids.length;
    this.currentRecipes = ids.filter(id => !(id in this.votes) || id === this.leavingId).map(toRecipe);
    this.likedRecipes = ids.filter(id => this.votes[id] && id !== this.leavingId).map(toRecipe);
    this.cdr.markForCheck();
  }

  get progress(): number {
    return this.total ? (this.total - this.currentRecipes.length) / this.total : 0;
  }

  /** Every recipe has been voted on, by you. */
  get finished(): boolean {
    return this.total > 0 && this.currentRecipes.length === 0;
  }

  get matched(): boolean {
    // Lets the last card leave before showing the result
    return this.session?.status === 'matched' && !this.leavingId;
  }

  get matchedRecipe(): Recipe | undefined {
    return this.recipes.get(this.session?.matchedRecipeId || '');
  }

  get alone(): boolean {
    return this.session?.memberCount === 1;
  }

  get everyoneFinished(): boolean {
    return !!this.session && this.session.finishedCount >= this.session.memberCount;
  }

  /** Transform of the top card: follows the finger, tilts with it, flies off when swiped. */
  get topCardTransform(): string {
    if (this.leaving) {
      // Just past the edge of the screen: a longer trip only makes the card look faster
      const distance = window.innerWidth + 150;
      const x = this.leaving === 'right' ? distance : -distance;
      return `translate(${x}px, ${this.dragY}px) rotate(${this.leaving === 'right' ? 20 : -20}deg)`;
    }
    return `translate(${this.dragX}px, ${this.dragY}px) rotate(${this.dragX * 0.06}deg)`;
  }

  /** 0 → 1 as the card is dragged towards a decision, drives the LIKE / NOPE stamps. */
  get likeOpacity(): number {
    return this.leaving === 'right' ? 1 : Math.min(Math.max(this.dragX / SWIPE_THRESHOLD, 0), 1);
  }

  get nopeOpacity(): number {
    return this.leaving === 'left' ? 1 : Math.min(Math.max(-this.dragX / SWIPE_THRESHOLD, 0), 1);
  }

  difficultyLabel(difficulty: NonNullable<Recipe['difficulty']>): string {
    return DIFFICULTY_LABELS[difficulty];
  }

  onPointerDown(event: PointerEvent) {
    if (this.leaving || this.deciding) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.pointerStart = { x: event.clientX, y: event.clientY };
    this.dragging = true;
  }

  onPointerMove(event: PointerEvent) {
    if (!this.dragging || !this.pointerStart) return;
    this.dragX = event.clientX - this.pointerStart.x;
    // Vertical movement is damped so the card mostly moves sideways
    this.dragY = (event.clientY - this.pointerStart.y) * 0.3;
    this.cdr.markForCheck();
  }

  onPointerUp() {
    if (!this.dragging) return;
    this.dragging = false;
    this.pointerStart = null;

    if (Math.abs(this.dragX) > SWIPE_THRESHOLD) {
      // Already leaning with the stamp showing: no need for the nudge
      this.flyOut(this.dragX > 0 ? 'right' : 'left');
    } else {
      // Not far enough: spring back to the middle
      this.dragX = 0;
      this.dragY = 0;
      this.cdr.markForCheck();
    }
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(event: KeyboardEvent) {
    if (event.key === 'ArrowLeft') {
      this.swipe('left');
    } else if (event.key === 'ArrowRight') {
      this.swipe('right');
    }
  }

  /** Button / keyboard swipe: lean the card with its stamp, then let it go. */
  swipe(direction: Direction) {
    if (this.leaving || this.deciding || this.matched || this.currentRecipes.length === 0) return;

    this.deciding = true;
    this.dragX = direction === 'right' ? NUDGE_PX : -NUDGE_PX;
    this.cdr.markForCheck();

    setTimeout(() => {
      this.deciding = false;
      this.flyOut(direction);
    }, NUDGE_MS);
  }

  private flyOut(direction: Direction) {
    if (this.leaving || this.currentRecipes.length === 0) return;

    const recipe = this.currentRecipes[0];
    const liked = direction === 'right';
    this.leaving = direction;
    this.leavingId = recipe.id;
    this.votes = { ...this.votes, [recipe.id]: liked };
    this.cdr.markForCheck();
    void this.sendVote(recipe.id, liked);

    setTimeout(() => {
      this.leaving = null;
      this.leavingId = null;
      this.dragX = 0;
      this.dragY = 0;
      this.updateCards();
    }, FLY_OUT_MS);
  }

  private async sendVote(recipeId: string, liked: boolean) {
    const round = this.session?.round;
    try {
      this.applySession(await this.swipeService.vote(this.householdId!, recipeId, liked));
    } catch (error) {
      console.error('Error sending the vote:', error);
      // Started over by someone else meanwhile: that vote no longer counts
      if (this.session?.round !== round) return;
      if ((error as { statusCode?: number }).statusCode === 404) {
        await this.refreshSession();
        return;
      }
      // The card comes back, to vote again
      const votes = { ...this.votes };
      delete votes[recipeId];
      this.votes = votes;
      this.updateCards();
      this.toastService.error("Ton vote n'a pas été enregistré. Vérifie ta connexion et réessaie.");
    }
  }

  /** A new round clears everyone's votes: asked first when others are concerned. */
  async restart() {
    if (!this.householdId) return;
    if (!this.alone && !(await this.confirm(
      'Recommencer ?', 'Les votes de tout le foyer seront effacés et les recettes remélangées.', 'Recommencer'
    ))) return;
    try {
      this.applySession(await this.swipeService.restart(this.householdId));
    } catch (error) {
      console.error('Error restarting the swipe session:', error);
      this.toastService.error((error as Error).message || 'Impossible de recommencer');
    }
  }

  /** Puts the chosen recipe in the meal plan, for tonight. */
  async planTonight() {
    const recipe = this.matchedRecipe;
    const date = this.session?.date;
    if (!recipe || !date || this.planning !== 'no') return;
    this.planning = 'saving';
    try {
      const dinner = (await this.mealPlanService.getMeals(date, date)).find(meal => meal.slot === 'dinner');
      if (dinner && dinner.recipeId !== recipe.id) {
        const planned = this.recipes.get(dinner.recipeId || '')?.title || dinner.label || 'un autre repas';
        if (!(await this.confirm('Remplacer le dîner ?', `« ${planned} » est déjà prévu ce soir.`, 'Remplacer'))) {
          this.planning = 'no';
          return;
        }
      }
      if (dinner?.recipeId !== recipe.id) {
        await this.mealPlanService.setMeal({
          date, slot: 'dinner', recipeId: recipe.id, servings: recipe.servings || this.session!.memberCount
        });
      }
      this.planning = 'done';
    } catch (error) {
      console.error('Error planning the matched recipe:', error);
      this.planning = 'no';
      this.toastService.error((error as Error).message || 'Impossible de prévoir ce repas');
    } finally {
      this.cdr.markForCheck();
    }
  }

  formatDay(iso: string): string {
    const [year, month, day] = iso.split('-').map(Number);
    return new Date(year, month - 1, day).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
  }

  private async confirm(header: string, message: string, action: string): Promise<boolean> {
    const alert = await this.alertController.create({
      header,
      message,
      buttons: [{ text: 'Annuler', role: 'cancel' }, { text: action, role: 'confirm' }]
    });
    await alert.present();
    return (await alert.onDidDismiss()).role === 'confirm';
  }

  async openRecipe(recipe: Recipe) {
    await this.modalController.dismiss();
    this.router.navigate(['/tabs/library/recipe', recipe.id]);
  }

  async close() {
    await this.modalController.dismiss();
  }
}
