import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  IonHeader, IonToolbar, IonTitle, IonContent, IonButton, IonIcon,
  IonToggle, IonBackButton, IonButtons, IonInput, IonSpinner, AlertController, ModalController, NavController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  chevronForward, homeOutline, phonePortraitOutline, mailOutline, mailUnreadOutline, checkmarkDoneOutline,
  heartOutline, peopleOutline, notificationsOffOutline, cartOutline, calendarOutline, folderOpenOutline,
  walletOutline, lockClosedOutline, logOutOutline, personOutline, trashOutline
} from 'ionicons/icons';
import { Subscription } from 'rxjs';
import { AuthService, MIN_PASSWORD_LENGTH } from '../../services/auth.service';
import { NotificationPrefs, NotificationPrefsService } from '../../services/notification-prefs.service';
import { PushService } from '../../services/push.service';
import { ToastService } from '../../services/toast.service';
import { User } from '../../models/user.model';
import { MemberAvatarComponent } from '../../components/member-avatar.component';
import { VerifyEmailModalComponent } from '../../components/verify-email-modal.component';
import { EditProfileModalComponent } from './edit-profile-modal.component';

interface PasswordForm {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

@Component({
  selector: 'app-settings',
  templateUrl: './settings.page.html',
  styleUrls: ['./settings.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    MemberAvatarComponent,
    IonHeader, IonToolbar, IonTitle, IonContent, IonButton, IonIcon,
    IonToggle, IonBackButton, IonButtons, IonInput, IonSpinner
  ]
})
export class SettingsPage implements OnInit, OnDestroy {
  readonly minPasswordLength = MIN_PASSWORD_LENGTH;
  currentUser: User | null = null;

  /** null until the server has answered */
  prefs: NotificationPrefs | null = null;
  prefsError = false;

  private readonly notificationTypes: { key: keyof NotificationPrefs; label: string; icon: string }[] = [
    { key: 'tasks', label: 'Tâches', icon: 'checkmark-done-outline' },
    { key: 'shopping', label: 'Liste de courses', icon: 'cart-outline' },
    { key: 'calendar', label: 'Calendrier', icon: 'calendar-outline' },
    { key: 'expenses', label: 'Dépenses', icon: 'wallet-outline' },
    { key: 'documents', label: 'Documents à renouveler', icon: 'folder-open-outline' },
    { key: 'swipe', label: 'Match de recettes', icon: 'heart-outline' },
    { key: 'household', label: 'Nouvelles du foyer', icon: 'people-outline' },
  ];

  private subscription?: Subscription;

  showPasswordForm = false;
  passwordForm: PasswordForm = this.emptyPasswordForm();
  passwordError = '';
  isChangingPassword = false;

  constructor(
    private authService: AuthService,
    private prefsService: NotificationPrefsService,
    private pushService: PushService,
    private toastService: ToastService,
    private alertController: AlertController,
    private modalController: ModalController,
    private navController: NavController
  ) {
    addIcons({
      chevronForward, homeOutline, phonePortraitOutline, mailOutline, mailUnreadOutline, checkmarkDoneOutline,
      heartOutline, peopleOutline, notificationsOffOutline, cartOutline, calendarOutline, folderOpenOutline,
      walletOutline, lockClosedOutline, logOutOutline, personOutline, trashOutline
    });
  }

  /** Emails are only sent for documents: the other types need push notifications. */
  get visibleTypes() {
    if (this.prefs?.push) return this.notificationTypes;
    return this.prefs?.email ? this.notificationTypes.filter(type => type.key === 'documents') : [];
  }

  ngOnInit() {
    this.subscription = this.authService.currentUser$.subscribe(user => this.currentUser = user);
    this.loadPrefs();
  }

  ngOnDestroy() {
    this.subscription?.unsubscribe();
  }

  // ---------- Account ----------

  async editProfile() {
    await this.openSheet(EditProfileModalComponent, { user: this.currentUser }, 'Profil enregistré', 'saved');
  }

  async verifyEmail() {
    await this.openSheet(VerifyEmailModalComponent, { email: this.currentUser?.email }, 'Email confirmé !', 'verified');
  }

  private async openSheet(component: typeof EditProfileModalComponent | typeof VerifyEmailModalComponent, componentProps: object, success: string, key: string) {
    const modal = await this.modalController.create({
      component, componentProps, breakpoints: [0, 1], initialBreakpoint: 1, cssClass: 'auto-sheet'
    });
    await modal.present();
    const { data } = await modal.onDidDismiss();
    if (data?.[key]) this.toastService.success(success);
  }

  /** The password is asked again: the deletion is immediate and cannot be undone. */
  async deleteAccount() {
    const alert = await this.alertController.create({
      header: 'Supprimer ton compte ?',
      message: 'C\'est immédiat et définitif. Tes documents privés et tes horaires seront effacés. Ce que tu as partagé '
        + 'reste visible par ton foyer, ou disparaît avec lui si tu en es le seul membre.',
      inputs: [{ name: 'password', type: 'password', placeholder: 'Ton mot de passe', attributes: { autocomplete: 'current-password' } }],
      buttons: [
        { text: 'Annuler', role: 'cancel' },
        { text: 'Supprimer', role: 'destructive' }
      ]
    });
    await alert.present();
    const { role, data } = await alert.onDidDismiss();
    if (role !== 'destructive') return;

    const password = data?.values?.password || '';
    if (!password) {
      this.toastService.error('Entre ton mot de passe pour supprimer ton compte');
      return;
    }
    try {
      await this.authService.deleteAccount(password);
      this.toastService.success('Ton compte a été supprimé');
      this.navController.navigateRoot('/welcome');
    } catch (error) {
      console.error('Delete account error:', error);
      this.toastService.error((error as Error).message || 'Impossible de supprimer ton compte');
    }
  }

  async logout() {
    const alert = await this.alertController.create({
      header: 'Se déconnecter ?',
      buttons: [
        { text: 'Annuler', role: 'cancel' },
        {
          text: 'Se déconnecter',
          role: 'destructive',
          handler: async () => {
            await this.authService.signOut();
            this.navController.navigateRoot('/auth/login');
          }
        }
      ]
    });

    await alert.present();
  }

  // ---------- Notifications ----------

  async loadPrefs() {
    this.prefsError = false;
    try {
      this.prefs = await this.prefsService.get();
    } catch (error) {
      console.error('Error loading notification settings:', error);
      this.prefsError = true;
    }
  }

  /** Saved on every change - no "save" button to forget. */
  async setPref(key: keyof NotificationPrefs, value: boolean) {
    if (!this.prefs || this.prefs[key] === value) return;
    this.prefs = { ...this.prefs, [key]: value };
    try {
      await this.prefsService.update({ [key]: value });
    } catch (error) {
      console.error('Error saving notification settings:', error);
      // The switch goes back to what the server still has
      this.prefs = { ...this.prefs, [key]: !value };
      this.toastService.error("Impossible d'enregistrer ce réglage. Vérifie ta connexion.");
      return;
    }
    if (key === 'push' && value && this.pushService.supported && !(await this.pushService.register(true))) {
      this.toastService.error('Autorise aussi les notifications de Mesnia dans les réglages de ton téléphone.');
    }
  }

  // ---------- Password ----------

  togglePasswordForm() {
    this.showPasswordForm = !this.showPasswordForm;
    if (!this.showPasswordForm) {
      this.passwordForm = this.emptyPasswordForm();
      this.passwordError = '';
    }
  }

  async changePassword() {
    this.passwordError = '';

    if (!this.passwordForm.currentPassword.trim()) {
      this.passwordError = 'Veuillez entrer votre mot de passe actuel';
      return;
    }

    if (!this.passwordForm.newPassword.trim()) {
      this.passwordError = 'Veuillez entrer le nouveau mot de passe';
      return;
    }

    if (this.passwordForm.newPassword.length < MIN_PASSWORD_LENGTH) {
      this.passwordError = `Le nouveau mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères`;
      return;
    }

    if (this.passwordForm.newPassword !== this.passwordForm.confirmPassword) {
      this.passwordError = 'Les mots de passe ne correspondent pas';
      return;
    }

    if (this.passwordForm.currentPassword === this.passwordForm.newPassword) {
      this.passwordError = 'Le nouveau mot de passe doit être différent de l\'ancien';
      return;
    }

    try {
      this.isChangingPassword = true;
      await this.authService.changePassword(
        this.passwordForm.currentPassword,
        this.passwordForm.newPassword
      );

      this.toastService.success('Mot de passe changé !');
      this.showPasswordForm = false;
      this.passwordForm = this.emptyPasswordForm();
    } catch (error: unknown) {
      console.error('Change password error:', error);
      this.passwordError = this.extractErrorMessage(error);
    } finally {
      this.isChangingPassword = false;
    }
  }

  private extractErrorMessage(error: unknown): string {
    const fallback = 'Erreur lors du changement de mot de passe';

    if (error instanceof Error) {
      return error.message;
    }

    if (typeof error === 'object' && error !== null && 'error' in error) {
      const httpError = error as Record<string, unknown>;
      if (typeof httpError.error === 'object' && httpError.error !== null && 'error' in httpError.error) {
        const apiError = httpError.error as Record<string, unknown>;
        return String(apiError.error || fallback);
      }
      return String(httpError.error || fallback);
    }

    return fallback;
  }

  private emptyPasswordForm(): PasswordForm {
    return { currentPassword: '', newPassword: '', confirmPassword: '' };
  }
}
