import { Component, OnInit, OnDestroy, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import {
  IonHeader, IonToolbar, IonTitle, IonContent, IonIcon, IonButtons, IonButton, ModalController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { checkmarkDone, cart, restaurant, sparkles, home, addCircle, calendar, time, airplane, folderOpen, settings, add, close, fastFood, wallet, mailUnreadOutline } from 'ionicons/icons';
import { TaskService } from '../../services/task.service';
import { ShoppingListService } from '../../services/shopping-list.service';
import { CalendarService } from '../../services/calendar.service';
import { Subscription, distinctUntilChanged } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { PushService } from '../../services/push.service';
import { ToastService } from '../../services/toast.service';
import { HomeWidgetType, User } from '../../models/user.model';
import { VerifyEmailModalComponent } from '../../components/verify-email-modal.component';
import { SwipePage } from '../swipe/swipe.page';
import { AddWidgetModalComponent } from './modals/add-widget-modal.component';
import { HomeWidgetCardComponent, WIDGET_TITLES } from './components/home-widget-card.component';

interface AppTile {
  label: string;
  icon: string;
  route?: string;
  action?: 'swipe';
  badge?: number;
}

@Component({
  selector: 'app-home',
  templateUrl: './home.page.html',
  styleUrls: ['./home.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    IonHeader, IonToolbar, IonTitle, IonContent, IonIcon, IonButtons, IonButton,
    HomeWidgetCardComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HomePage implements OnInit, OnDestroy {
  private tasksSubscription?: Subscription;
  private shoppingSubscription?: Subscription;
  private calendarSubscription?: Subscription;
  private userSubscription?: Subscription;
  /** Account whose email is still to be confirmed, unless the reminder was closed */
  unverifiedUser: User | null = null;
  displayName: string = '';
  todayLabel: string = '';

  appTiles: AppTile[] = [];
  homeWidgets: HomeWidgetType[] = [];
  readonly widgetTitles = WIDGET_TITLES;

  /** Widgets used to be kept on the phone, shared by all its accounts */
  private static readonly LEGACY_WIDGETS_KEY = 'wevy_home_widgets';
  /** Saves run one after the other, so that the last choice wins */
  private widgetSaves: Promise<void> = Promise.resolve();
  private pendingWidgetSaves = 0;

  /** Holds the id of the account that closed the "confirm your email" reminder */
  private static readonly EMAIL_REMINDER_KEY = 'mesnia_email_reminder_closed';

  private static readonly TILE_DEFS: Omit<AppTile, 'badge'>[] = [
    { label: 'Tâches', icon: 'checkmark-done', route: '/tabs/tasks' },
    { label: 'Courses', icon: 'cart', route: '/tabs/shopping' },
    { label: 'Repas de la semaine', icon: 'fast-food', route: '/tabs/meal-plan' },
    { label: 'Recettes', icon: 'restaurant', route: '/tabs/library' },
    { label: 'Découvrir une recette', icon: 'sparkles', action: 'swipe' },
    { label: 'Ajouter une recette', icon: 'add-circle', route: '/tabs/add-recipe' },
    { label: 'Calendrier', icon: 'calendar', route: '/tabs/calendar' },
    { label: 'Dépenses', icon: 'wallet', route: '/tabs/expenses' },
    { label: 'Horaires', icon: 'time', route: '/tabs/schedules' },
    { label: 'Voyage', icon: 'airplane', route: '/tabs/trips' },
    { label: 'Documents', icon: 'folder-open', route: '/tabs/documents' },
    { label: 'Mon foyer', icon: 'home', route: '/tabs/settings/household' },
  ];

  constructor(
    private taskService: TaskService,
    private shoppingService: ShoppingListService,
    private calendarService: CalendarService,
    private router: Router,
    private authService: AuthService,
    private pushService: PushService,
    private toastService: ToastService,
    private modalController: ModalController,
    private cdr: ChangeDetectorRef
  ) {
    addIcons({ checkmarkDone, cart, restaurant, sparkles, home, addCircle, calendar, time, airplane, folderOpen, settings, add, close, fastFood, wallet, mailUnreadOutline });
    this.appTiles = HomePage.TILE_DEFS.map(tile => ({ ...tile }));
    this.todayLabel = this.formatToday();
  }

  /** The widgets of the account, unless a change made here is still being saved. */
  private showWidgets(user: User | null) {
    if (this.pendingWidgetSaves > 0) return;
    this.homeWidgets = user?.homeWidgets || [];
    if (user) this.moveLegacyWidgets(user);
  }

  /** Shown right away, then saved on the account; back to the saved ones if that fails. */
  private saveHomeWidgets(widgets: HomeWidgetType[]): Promise<boolean> {
    this.homeWidgets = widgets;
    this.pendingWidgetSaves++;
    const save = this.widgetSaves.then(async () => {
      let saved = false;
      try {
        saved = !!(await this.authService.updateProfile({ homeWidgets: widgets })).homeWidgets;
      } catch (error) {
        console.error('Error saving the home widgets:', error);
        this.toastService.error("Impossible d'enregistrer tes widgets. Vérifie ta connexion.");
      }
      this.pendingWidgetSaves--;
      this.showWidgets(this.authService.getCurrentUser());
      this.cdr.markForCheck();
      return saved;
    });
    this.widgetSaves = save.then(() => undefined);
    return save;
  }

  /** Widgets chosen on this phone before they were saved on the account: given to the first one signed in. */
  private async moveLegacyWidgets(user: User) {
    const raw = localStorage.getItem(HomePage.LEGACY_WIDGETS_KEY);
    if (!raw) return;
    // Removed first: saving emits the user again, which must not start another move
    localStorage.removeItem(HomePage.LEGACY_WIDGETS_KEY);
    if (user.homeWidgets) return;
    let widgets: HomeWidgetType[] = [];
    try {
      const stored: unknown = JSON.parse(raw);
      if (Array.isArray(stored)) widgets = stored.filter((type): type is HomeWidgetType => type in WIDGET_TITLES);
    } catch {
      return;
    }
    if (widgets.length > 0 && !(await this.saveHomeWidgets(widgets))) {
      // Tried again next time
      localStorage.setItem(HomePage.LEGACY_WIDGETS_KEY, raw);
    }
  }

  private formatToday(): string {
    const formatted = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  }

  async ngOnInit() {
    this.shoppingSubscription = this.shoppingService.currentList$
      .pipe(
        distinctUntilChanged((prev, curr) =>
          JSON.stringify(prev?.items) === JSON.stringify(curr?.items)
        )
      )
      .subscribe(() => {
        this.updateShoppingBadge();
        this.cdr.markForCheck();
      });

    this.tasksSubscription = this.taskService.tasks$.subscribe(() => {
      this.updateTasksBadge();
      this.cdr.markForCheck();
    });

    this.calendarSubscription = this.calendarService.events$.subscribe(() => {
      this.updateCalendarBadge();
      this.cdr.markForCheck();
    });

    this.updateTasksBadge();
    this.updateShoppingBadge();
    this.updateCalendarBadge();

    await this.authService.waitForInit();
    this.userSubscription = this.authService.currentUser$.subscribe(user => {
      this.displayName = user?.displayName || '';
      this.showWidgets(user);
      const closed = localStorage.getItem(HomePage.EMAIL_REMINDER_KEY) === user?.id;
      this.unverifiedUser = user && user.emailVerified === false && !closed ? user : null;
      this.cdr.markForCheck();
    });
    // First visit after signing in: may the phone show notifications?
    this.pushService.askOnce().catch(error => console.error('Push permission request failed:', error));
  }

  ngOnDestroy() {
    this.tasksSubscription?.unsubscribe();
    this.shoppingSubscription?.unsubscribe();
    this.calendarSubscription?.unsubscribe();
    this.userSubscription?.unsubscribe();
  }

  private updateTasksBadge() {
    const uncompletedTasks = this.taskService.getTodayTasks();
    this.setTileBadge('Tâches', uncompletedTasks.length);
  }

  private updateShoppingBadge() {
    const shoppingList = this.shoppingService.getCurrentListSnapshot();
    const uncheckedItems = (shoppingList?.items || []).filter(item => !item.isChecked);
    this.setTileBadge('Courses', uncheckedItems.length);
  }

  private updateCalendarBadge() {
    this.setTileBadge('Calendrier', this.calendarService.countInMonth(new Date()));
  }

  private setTileBadge(label: string, count: number) {
    const tile = this.appTiles.find(t => t.label === label);
    if (tile) {
      tile.badge = count > 0 ? count : undefined;
      this.appTiles = [...this.appTiles];
    }
  }

  async goToTile(tile: AppTile) {
    if (tile.action === 'swipe') {
      await this.openSwipeMode();
    } else if (tile.route) {
      this.router.navigate([tile.route]);
    }
  }

  goTo(route: string) {
    this.router.navigate([route]);
  }

  goToSettings() {
    this.router.navigate(['/tabs/settings']);
  }

  async verifyEmail() {
    const modal = await this.modalController.create({
      component: VerifyEmailModalComponent,
      componentProps: { email: this.unverifiedUser?.email },
      breakpoints: [0, 1],
      initialBreakpoint: 1,
      cssClass: 'auto-sheet'
    });
    await modal.present();
    const { data } = await modal.onDidDismiss();
    if (data?.verified) this.toastService.success('Email confirmé !');
  }

  /** Still available in the settings. */
  closeEmailReminder() {
    localStorage.setItem(HomePage.EMAIL_REMINDER_KEY, this.unverifiedUser?.id || '');
    this.unverifiedUser = null;
  }

  async openAddWidgetModal() {
    const modal = await this.modalController.create({
      component: AddWidgetModalComponent,
      componentProps: { existingWidgets: this.homeWidgets },
      breakpoints: [0, 1],
      initialBreakpoint: 1,
      cssClass: 'auto-sheet'
    });

    await modal.present();

    const { data } = await modal.onDidDismiss();
    if (data?.type && !this.homeWidgets.includes(data.type)) {
      this.saveHomeWidgets([...this.homeWidgets, data.type]);
      this.cdr.markForCheck();
    }
  }

  removeWidget(type: HomeWidgetType, event: Event) {
    event.stopPropagation();
    this.saveHomeWidgets(this.homeWidgets.filter(w => w !== type));
  }

  private async openSwipeMode() {
    const modal = await this.modalController.create({
      component: SwipePage,
      // Fullscreen, so no backdrop to tap: backdropDismiss only lets the Android back gesture close it
      cssClass: 'fullscreen-modal'
    });
    await modal.present();
  }

}
