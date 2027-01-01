import { Component, Input, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  IonHeader, IonToolbar, IonTitle, IonButton, IonButtons, IonIcon, ModalController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { close } from 'ionicons/icons';
import { AuthService } from '../services/auth.service';

const CODE_LENGTH = 6;
const RESEND_DELAY_S = 60;

/** Asks for the 6-digit code sent by email at sign-up. Dismisses with `{ verified: true }`. */
@Component({
  selector: 'app-verify-email-modal',
  standalone: true,
  imports: [FormsModule, IonHeader, IonToolbar, IonTitle, IonButton, IonButtons, IonIcon],
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-title>Confirmer mon email</ion-title>
        <ion-buttons slot="end">
          <ion-button fill="clear" (click)="dismiss()" aria-label="Fermer">
            <ion-icon slot="icon-only" name="close"></ion-icon>
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <div class="sheet-body ion-content-scroll-host">
      <p class="intro">
        Entre le code à 6 chiffres envoyé à <strong>{{ email }}</strong>. Il est valable 30 minutes :
        s'il a expiré, demande-en un nouveau. Pense à regarder dans tes spams.
      </p>

      <input
        class="form-input code"
        type="text"
        inputmode="numeric"
        autocomplete="one-time-code"
        [ngModel]="code"
        (ngModelChange)="onCode($event)"
        (keyup.enter)="verify()"
        maxlength="6"
        placeholder="000000"
        aria-label="Code à 6 chiffres"
      />

      @if (error) {
        <p class="form-error" role="alert">{{ error }}</p>
      }
      @if (info) {
        <p class="info" role="status">{{ info }}</p>
      }

      <button class="primary-btn" (click)="verify()" [disabled]="busy || code.length !== codeLength">Confirmer</button>
      <button class="resend" (click)="resend()" [disabled]="busy || wait > 0">
        {{ wait > 0 ? 'Nouveau code possible dans ' + wait + ' s' : 'Recevoir un nouveau code' }}
      </button>
    </div>
  `,
  styleUrls: ['../../theme/_sheet-form.scss'],
  styles: [`
    .intro {
      margin: 0 0 18px;
      line-height: 1.5;
      color: var(--ion-color-dark-tint);
      overflow-wrap: anywhere;
    }

    .code {
      height: 60px;
      font-size: 28px;
      font-weight: 800;
      letter-spacing: 0.3em;
      text-align: center;
      font-variant-numeric: tabular-nums;
    }

    .info {
      margin: 12px 0 0 4px;
      font-size: var(--text-sm);
      color: var(--tile-icon-dark);
    }

    .resend {
      display: block;
      margin: 14px auto 8px;
      padding: 8px;
      border: none;
      background: transparent;
      color: var(--tile-icon-dark);
      font: inherit;
      font-size: var(--text-sm);
      font-weight: 700;
      cursor: pointer;

      &:disabled {
        color: var(--ion-color-medium);
      }
    }
  `]
})
export class VerifyEmailModalComponent implements OnDestroy {
  @Input() email = '';

  readonly codeLength = CODE_LENGTH;
  code = '';
  error = '';
  info = '';
  busy = false;
  /** Seconds before another code can be asked for */
  wait = 0;
  private timer?: ReturnType<typeof setInterval>;

  constructor(private authService: AuthService, private modalController: ModalController) {
    addIcons({ close });
  }

  ngOnDestroy() {
    clearInterval(this.timer);
  }

  onCode(value: string) {
    this.code = value.replace(/\D/g, '').slice(0, CODE_LENGTH);
    this.error = '';
  }

  async verify() {
    if (this.busy || this.code.length !== CODE_LENGTH) return;
    this.busy = true;
    this.error = '';
    this.info = '';
    try {
      await this.authService.verifyEmail(this.code);
      this.modalController.dismiss({ verified: true });
    } catch (error) {
      this.error = (error as Error).message || 'Impossible de vérifier ce code';
      this.code = '';
    } finally {
      this.busy = false;
    }
  }

  async resend() {
    if (this.busy || this.wait > 0) return;
    this.busy = true;
    this.error = '';
    this.info = '';
    try {
      await this.authService.sendVerificationCode();
      this.info = 'Nouveau code envoyé : seul le dernier reçu fonctionne.';
      this.code = '';
      this.startWait();
    } catch (error) {
      this.error = (error as Error).message || "Impossible d'envoyer le code";
    } finally {
      this.busy = false;
    }
  }

  dismiss() {
    this.modalController.dismiss();
  }

  private startWait() {
    clearInterval(this.timer);
    this.wait = RESEND_DELAY_S;
    this.timer = setInterval(() => {
      if (--this.wait <= 0) clearInterval(this.timer);
    }, 1000);
  }
}
