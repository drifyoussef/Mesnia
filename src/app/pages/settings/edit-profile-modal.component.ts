import { Component, Input, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  IonHeader, IonToolbar, IonTitle, IonButton, IonButtons, IonIcon, ModalController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { cameraOutline, close } from 'ionicons/icons';
import { AuthService } from '../../services/auth.service';
import { User } from '../../models/user.model';
import { MemberAvatarComponent } from '../../components/member-avatar.component';
import { squareAvatar } from '../../utils/image.utils';

/** First name and picture of the account. Dismisses with `{ saved: true }`. */
@Component({
  selector: 'app-edit-profile-modal',
  standalone: true,
  imports: [FormsModule, MemberAvatarComponent, IonHeader, IonToolbar, IonTitle, IonButton, IonButtons, IonIcon],
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-title>Mon profil</ion-title>
        <ion-buttons slot="end">
          <ion-button fill="clear" (click)="dismiss()" aria-label="Fermer">
            <ion-icon slot="icon-only" name="close"></ion-icon>
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <div class="sheet-body ion-content-scroll-host">
      <div class="photo">
        <button class="photo-btn" (click)="photoInput.click()" [attr.aria-label]="avatar ? 'Changer la photo' : 'Ajouter une photo'">
          <app-member-avatar [name]="displayName" [photo]="avatar" [size]="104"></app-member-avatar>
          <span class="photo-badge"><ion-icon name="camera-outline"></ion-icon></span>
        </button>
        @if (avatar) {
          <button class="photo-remove" (click)="avatar = null">Retirer la photo</button>
        }
        <input #photoInput hidden type="file" accept="image/*" aria-label="Photo de profil" (change)="onPhoto($event)" />
      </div>

      <div class="form-field">
        <label class="field-label" for="profile-name">Prénom</label>
        <input id="profile-name" class="form-input" type="text" [(ngModel)]="displayName" maxlength="60" autocomplete="given-name" (keyup.enter)="save()" />
      </div>
      <p class="form-hint">Les membres de ton foyer voient ton prénom et ta photo.</p>

      @if (error) {
        <p class="form-error" role="alert">{{ error }}</p>
      }
      <button class="primary-btn" (click)="save()" [disabled]="saving || !displayName.trim()">Enregistrer</button>
    </div>
  `,
  styleUrls: ['../../../theme/_sheet-form.scss'],
  styles: [`
    .photo {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      margin: 4px 0 20px;
    }

    .photo-btn {
      position: relative;
      padding: 0;
      border: none;
      border-radius: 50%;
      background: transparent;
      cursor: pointer;
    }

    .photo-badge {
      position: absolute;
      right: -2px;
      bottom: 2px;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 34px;
      height: 34px;
      border-radius: 50%;
      background: #FFFFFF;
      box-shadow: var(--shadow-base);
      color: var(--ion-color-primary);
      font-size: 18px;
    }

    .photo-remove {
      padding: 6px;
      border: none;
      background: transparent;
      color: var(--ion-color-danger);
      font: inherit;
      font-size: var(--text-sm);
      font-weight: 600;
      cursor: pointer;
    }

    .form-field {
      margin-bottom: 0;
    }
  `]
})
export class EditProfileModalComponent implements OnInit {
  @Input() user!: User;

  displayName = '';
  avatar: string | null = null;
  error = '';
  saving = false;

  constructor(private authService: AuthService, private modalController: ModalController) {
    addIcons({ cameraOutline, close });
  }

  ngOnInit() {
    this.displayName = this.user.displayName;
    this.avatar = this.user.avatar || null;
  }

  async onPhoto(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // choosing the same file again must work
    if (!file) return;
    this.error = '';
    try {
      this.avatar = await squareAvatar(file);
    } catch {
      this.error = "Cette image ne peut pas être lue. Essaie avec une photo JPEG ou PNG.";
    }
  }

  async save() {
    const displayName = this.displayName.trim();
    if (this.saving || !displayName) return;
    this.saving = true;
    this.error = '';
    try {
      await this.authService.updateProfile({
        displayName,
        ...(this.avatar !== (this.user.avatar || null) ? { avatar: this.avatar } : {})
      });
      this.modalController.dismiss({ saved: true });
    } catch (error) {
      this.error = (error as Error).message || "Impossible d'enregistrer ton profil";
    } finally {
      this.saving = false;
    }
  }

  dismiss() {
    this.modalController.dismiss();
  }
}
