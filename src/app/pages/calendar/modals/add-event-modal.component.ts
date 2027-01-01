import { Component, Input, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import {
  IonHeader, IonToolbar, IonTitle, IonButton,
  IonInput, IonButtons, IonModal, IonDatetime, IonIcon, ModalController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { timeOutline, locationOutline, close } from 'ionicons/icons';
import { Subject, Subscription, of } from 'rxjs';
import { debounceTime, distinctUntilChanged, switchMap, map, catchError } from 'rxjs/operators';
import { CalendarEvent, EVENT_PERIODS, EVENT_TYPES, EventPeriod, EventType } from '../../../models/calendar-event.model';

interface AddressFeature {
  properties: { label: string };
}

@Component({
  selector: 'app-add-event-modal',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    IonHeader, IonToolbar, IonTitle, IonButton,
    IonInput, IonButtons, IonModal, IonDatetime, IonIcon
  ],
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-title>{{ event ? "Modifier l'événement" : 'Nouvel événement' }}</ion-title>
        <ion-buttons slot="end">
          <ion-button fill="clear" color="danger" (click)="dismiss()">Annuler</ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <div class="sheet-body ion-content-scroll-host">
      @if (event) {
        <!-- Editing: the date can move (postponing) -->
        <div class="form-field">
          <label class="field-label" for="event-date-input">{{ every ? 'Première date' : 'Date' }}</label>
          <input id="event-date-input" class="form-input" type="date" [(ngModel)]="date" name="date" />
        </div>
      } @else {
        <p class="event-date">{{ formattedDate }}</p>
      }

      <div class="form-field">
        <span class="field-label">Titre de l'événement</span>
        <ion-input
          #eventTitleInput
          [(ngModel)]="title"
          name="title"
          aria-label="Titre de l'événement"
          placeholder="Ex: Anniversaire de Léa..."
          type="text"
        ></ion-input>
      </div>

      <div class="form-field">
        <span class="field-label">Heure (optionnel)</span>
        <div class="time-row">
          <button id="open-time-picker" class="time-trigger">
            <ion-icon name="time-outline"></ion-icon>
            <span>{{ time || 'Choisir une heure' }}</span>
          </button>
          @if (time) {
            <button class="time-clear" (click)="clearTime()" aria-label="Retirer l'heure">
              <ion-icon name="close"></ion-icon>
            </button>
          }
        </div>
      </div>

      <div class="form-field">
        <span class="field-label">Répétition</span>
        <div class="period-chips">
          @for (option of periods; track option.value) {
            <button
              class="period-chip"
              [class.selected]="every === option.value"
              [attr.aria-pressed]="every === option.value"
              (click)="every = option.value"
            >
              {{ option.label }}
            </button>
          }
        </div>
        @if (every) {
          <div class="until-row">
            <label class="until-label" for="event-until">Jusqu'au (optionnel)</label>
            <input id="event-until" class="form-input" type="date" [(ngModel)]="until" name="until" [min]="date" />
          </div>
          @if (untilTooEarly) {
            <p class="field-error">La répétition doit se terminer après la première date</p>
          }
        }
      </div>

      <div class="form-field location-field">
        <span class="field-label">Lieu (optionnel)</span>
        <ion-input
          [(ngModel)]="location"
          (ionInput)="onLocationInput($event)"
          (ionBlur)="onLocationBlur()"
          (ionFocus)="onLocationFocus()"
          name="location"
          aria-label="Lieu"
          placeholder="Ex: 24 rue du Palais, Paris..."
          type="text"
          autocomplete="off"
        ></ion-input>

        @if (showSuggestions && locationSuggestions.length > 0) {
          <div class="suggestions-list">
            @for (suggestion of locationSuggestions; track suggestion) {
              <button class="suggestion-item" (mousedown)="selectLocation(suggestion)">
                <ion-icon name="location-outline"></ion-icon>
                <span>{{ suggestion }}</span>
              </button>
            }
          </div>
        }
      </div>

      <div class="form-field">
        <span class="field-label">Type d'événement</span>
        <div class="type-chips">
          @for (option of eventTypes; track option.value) {
            <button
              class="type-chip"
              [class.selected]="selectedType === option.value"
              [style.--chip-color]="option.color"
              (click)="selectedType = option.value"
            >
              <span class="type-chip-dot" [style.background]="option.color"></span>
              {{ option.label }}
            </button>
          }
        </div>
      </div>

      <ion-button
        expand="block"
        (click)="addEvent()"
        [disabled]="!title.trim() || !date || untilTooEarly"
        class="mt-6"
      >
        {{ event ? 'Enregistrer' : "Ajouter l'événement" }}
      </ion-button>
    </div>

    <ion-modal trigger="open-time-picker" class="time-picker-modal" #timeModalRef>
      <ng-template>
        <div class="time-picker-content">
          <ion-datetime
            presentation="time"
            [value]="timeIso"
            (ionChange)="onTimeChange($event)"
            locale="fr-FR"
            color="primary"
          ></ion-datetime>
          <ion-button expand="block" (click)="timeModalRef.dismiss()">Valider</ion-button>
        </div>
      </ng-template>
    </ion-modal>
  `,
  styles: [`
    .event-date {
      color: var(--ion-color-medium);
      font-weight: 600;
      margin: 0 0 20px;
      text-transform: capitalize;
    }

    .time-trigger {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      height: 48px;
      padding: 0 16px;
      border: none;
      border-radius: var(--radius-xl);
      background: #FFFFFF;
      box-shadow: var(--shadow-base);
      color: var(--ion-text-color);
      font-size: var(--text-base);
      cursor: pointer;
      text-align: left;

      ion-icon {
        font-size: 20px;
        color: var(--ion-color-primary);
        flex-shrink: 0;
      }

      &:active {
        background: var(--ion-color-light-shade, #eef0f4);
      }
    }

    .time-row {
      display: flex;
      gap: 8px;
    }

    .time-clear {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 48px;
      height: 48px;
      flex-shrink: 0;
      border: none;
      border-radius: 12px;
      background: rgba(var(--ion-color-danger-rgb), 0.1);
      color: var(--ion-color-danger);
      cursor: pointer;

      ion-icon {
        font-size: 20px;
      }
    }

    .period-chips {
      display: flex;
      gap: 6px;
    }

    .period-chip {
      flex: 1;
      padding: 9px 4px;
      border: 2px solid var(--ion-border-subtle);
      border-radius: var(--radius-full);
      background: #FFFFFF;
      color: var(--ion-text-color);
      font: inherit;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;

      &.selected {
        border-color: var(--tile-icon);
        background: var(--tile-bg);
        color: var(--tile-icon-dark);
      }
    }

    .until-row {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-top: 12px;

      .form-input {
        flex: 1;
      }
    }

    .until-label {
      margin-left: 4px;
      font-size: var(--text-sm);
      color: var(--ion-color-medium-shade);
    }

    .field-error {
      margin: 8px 0 0 4px;
      font-size: 12px;
      color: var(--ion-color-danger);
    }

    .location-field {
      position: relative;
    }

    .suggestions-list {
      position: absolute;
      top: calc(100% + 4px);
      left: 0;
      right: 0;
      z-index: 20;
      background: #FFFFFF;
      border-radius: 12px;
      box-shadow: var(--shadow-lg);
      overflow: hidden;
      max-height: 220px;
      overflow-y: auto;
    }

    .suggestion-item {
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
      padding: 10px 14px;
      border: none;
      background: transparent;
      text-align: left;
      font-size: 13px;
      color: var(--ion-text-color);
      cursor: pointer;

      & + & {
        border-top: 1px solid var(--color-gray-100);
      }

      ion-icon {
        font-size: 16px;
        color: var(--tile-icon);
        flex-shrink: 0;
      }

      &:active {
        background: var(--ion-color-light);
      }
    }

    .type-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .type-chip {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 8px 14px;
      border-radius: var(--radius-full);
      border: 2px solid var(--ion-border-subtle);
      background: #FFFFFF;
      font-size: 13px;
      font-weight: 600;
      color: var(--ion-text-color);
      cursor: pointer;
      transition: border-color 0.15s ease, background 0.15s ease;

      &.selected {
        border-color: var(--chip-color);
        background: var(--chip-color);
        color: #FFFFFF;
      }
    }

    .type-chip-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      flex-shrink: 0;
      border: 1.5px solid #FFFFFF;
    }

    .mt-6 {
      margin-top: 24px;
    }
  `]
})
export class AddEventModalComponent implements OnInit, OnDestroy {
  @Input() date: string = '';
  @Input() formattedDate: string = '';
  /** Given when editing an existing event: the form starts from its values. */
  @Input() event?: CalendarEvent;

  title = '';
  time = '';
  timeIso = new Date().toISOString();
  location = '';
  eventTypes = EVENT_TYPES;
  selectedType: EventType = EVENT_TYPES[0].value;

  readonly periods: { value: EventPeriod | null; label: string }[] = [{ value: null, label: 'Jamais' }, ...EVENT_PERIODS];
  every: EventPeriod | null = null;
  until = '';

  locationSuggestions: string[] = [];
  showSuggestions = false;

  private locationQuery$ = new Subject<string>();
  private querySubscription?: Subscription;

  constructor(
    private modalController: ModalController,
    private http: HttpClient
  ) {
    addIcons({ timeOutline, locationOutline, close });
  }

  ngOnInit() {
    if (this.event) {
      this.title = this.event.title;
      this.date = this.event.date;
      this.time = this.event.time || '';
      this.location = this.event.location || '';
      this.selectedType = this.event.type;
      this.every = this.event.recurrence?.every || null;
      this.until = this.event.recurrence?.until || '';
      if (this.event.time) {
        this.timeIso = `${this.event.date}T${this.event.time}:00`;
      }
    }

    this.querySubscription = this.locationQuery$
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        switchMap(query => {
          if (!query || query.trim().length < 3) {
            return of([]);
          }
          return this.http
            .get<{ features: AddressFeature[] }>(
              `https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(query)}&limit=5`
            )
            .pipe(
              map(res => res.features.map(f => f.properties.label)),
              catchError(() => of([]))
            );
        })
      )
      .subscribe(suggestions => {
        this.locationSuggestions = suggestions;
      });
  }

  ngOnDestroy() {
    this.querySubscription?.unsubscribe();
  }

  get untilTooEarly(): boolean {
    return Boolean(this.every && this.until && this.until < this.date);
  }

  onLocationInput(event: CustomEvent) {
    const value = (event.detail as { value?: string })?.value || '';
    this.location = value;
    this.locationQuery$.next(value);
  }

  onLocationFocus() {
    this.showSuggestions = true;
  }

  onLocationBlur() {
    // Slight delay so a suggestion's (mousedown) has time to fire before the list unmounts
    setTimeout(() => (this.showSuggestions = false), 150);
  }

  selectLocation(label: string) {
    this.location = label;
    this.locationSuggestions = [];
    this.showSuggestions = false;
  }

  onTimeChange(event: CustomEvent) {
    const iso = (event.detail as { value?: string })?.value;
    if (!iso) return;
    this.timeIso = iso;
    const match = iso.match(/T(\d{2}):(\d{2})/);
    if (match) {
      this.time = `${match[1]}:${match[2]}`;
    }
  }

  clearTime() {
    this.time = '';
  }

  dismiss() {
    this.modalController.dismiss();
  }

  addEvent() {
    if (!this.title.trim() || !this.date || this.untilTooEarly) return;

    const type = this.eventTypes.find(t => t.value === this.selectedType) || this.eventTypes[0];

    this.modalController.dismiss({
      [this.event ? 'updated' : 'added']: true,
      event: {
        title: this.title.trim(),
        date: this.date,
        time: this.time || undefined,
        location: this.location.trim() || undefined,
        type: type.value,
        color: type.color,
        recurrence: this.every ? { every: this.every, until: this.until || undefined } : undefined
      }
    });
  }
}
