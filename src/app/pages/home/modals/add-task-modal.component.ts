import { Component, OnInit, CUSTOM_ELEMENTS_SCHEMA, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  IonHeader, IonToolbar, IonTitle, IonButton,
  IonInput, IonButtons, IonToggle, ModalController
} from '@ionic/angular/standalone';
import { HouseholdService } from '../../../services/household.service';
import { HouseholdMember } from '../../../models/user.model';
import { PERIOD_LABELS, Task, TaskInput, TaskPeriod } from '../../../models/task.model';
import { toIsoDate } from '../../../utils/date.utils';

/** Create a task, or edit one when `task` is given. Dismisses with `{ input: TaskInput }`. */
@Component({
  selector: 'app-add-task-modal',
  standalone: true,
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  imports: [
    CommonModule,
    FormsModule,
    IonHeader, IonToolbar, IonTitle, IonButton,
    IonInput, IonButtons, IonToggle
  ],
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-title>{{ task ? 'Modifier la tâche' : 'Ajouter une tâche' }}</ion-title>
        <ion-buttons slot="end">
          <ion-button fill="clear" color="danger" (click)="dismiss()">Annuler</ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <div class="sheet-body ion-content-scroll-host">
      <div class="form-field">
        <label class="field-label" for="task-title">Titre de la tâche</label>
        <ion-input
          #taskTitleInput
          id="task-title"
          [(ngModel)]="taskTitle"
          name="taskTitle"
          placeholder="Ex: Sortir les poubelles"
          type="text"
        ></ion-input>
      </div>

      <div class="form-field">
        <span class="field-label">Assigner à</span>
        <div class="member-picker">
          @for (member of householdMembers; track member.userId) {
            <button
              class="member-chip"
              [class.selected]="assignedTo === member.userId"
              (click)="assignedTo = member.userId"
            >
              <span class="member-avatar" [style.background]="getAvatarColor(member.displayName)">
                {{ member.displayName.charAt(0).toUpperCase() }}
              </span>
              <span class="member-name">{{ member.displayName }}</span>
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
              (click)="selectPeriod(option.value)"
            >
              {{ option.label }}
            </button>
          }
        </div>
      </div>

      <div class="form-field">
        <label class="field-label" for="task-date">{{ every ? 'Prochaine fois' : 'Date (optionnel)' }}</label>
        <input id="task-date" class="form-input" type="date" [(ngModel)]="dueDate" name="dueDate" />
        @if (every && !dueDate) {
          <p class="field-error">Choisis une date pour une tâche qui se répète</p>
        }
      </div>

      @if (every && householdMembers.length > 1) {
        <div class="form-field rotate-row">
          <span>
            <span class="rotate-label">À tour de rôle</span>
            <span class="rotate-hint">Passe au membre suivant à chaque fois</span>
          </span>
          <ion-toggle [(ngModel)]="rotate" name="rotate" aria-label="À tour de rôle"></ion-toggle>
        </div>
      }

      <ion-button
        expand="block"
        (click)="save()"
        [disabled]="!canSave"
        class="mt-6"
      >
        {{ task ? 'Enregistrer' : 'Ajouter la tâche' }}
      </ion-button>
    </div>
  `,
  styles: [`
    .member-picker {
      display: flex;
      flex-wrap: wrap;
      gap: 14px;
    }

    .member-chip {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      width: 64px;
      border: none;
      background: transparent;
      padding: 0;
      cursor: pointer;
    }

    .member-avatar {
      width: 44px;
      height: 44px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      color: #FFFFFF;
      font-size: 16px;
      font-weight: 700;
      box-shadow: var(--shadow-sm);
      border: 3px solid transparent;
      transition: border-color 0.15s ease, transform 0.15s ease;
    }

    .member-chip.selected .member-avatar {
      border-color: var(--ion-color-primary);
      transform: scale(1.08);
    }

    .member-name {
      font-size: 12px;
      font-weight: 600;
      color: var(--ion-color-medium);
      text-align: center;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 100%;
    }

    .member-chip.selected .member-name {
      color: var(--ion-color-primary);
    }

    .period-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .period-chip {
      padding: 8px 14px;
      border: 2px solid var(--ion-border-subtle);
      border-radius: var(--radius-full);
      background: #FFFFFF;
      color: var(--ion-text-color);
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      transition: border-color 0.15s ease, background 0.15s ease;
    }

    .period-chip.selected {
      border-color: var(--ion-color-primary);
      background: var(--ion-color-primary);
      color: #FFFFFF;
    }

    .field-error {
      margin: 8px 0 0 4px;
      color: var(--ion-color-danger);
      font-size: var(--text-sm);
    }

    .rotate-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 12px 16px;
      border-radius: var(--radius-xl);
      background: #FFFFFF;
      box-shadow: var(--shadow-base);
    }

    .rotate-label {
      display: block;
      font-weight: 600;
    }

    .rotate-hint {
      display: block;
      font-size: 12px;
      color: var(--ion-color-medium-shade);
    }

    .mt-6 {
      margin-top: 24px;
    }
  `]
})
export class AddTaskModalComponent implements OnInit {
  @Input() householdMembers: HouseholdMember[] = [];
  /** Given when editing an existing task: the form starts from its values. */
  @Input() task?: Task;

  taskTitle: string = '';
  assignedTo: string = '';
  /** YYYY-MM-DD, '' when the task has no date */
  dueDate = '';
  /** null: the task does not repeat */
  every: TaskPeriod | null = null;
  rotate = false;

  readonly periods: { value: TaskPeriod | null; label: string }[] = [
    { value: null, label: 'Jamais' },
    { value: 'day', label: PERIOD_LABELS.day },
    { value: 'week', label: PERIOD_LABELS.week },
    { value: 'month', label: PERIOD_LABELS.month }
  ];

  private readonly avatarColors = ['#74B39D', '#4F8A76', '#6FA8DC', '#9FB5AC', '#5C9EA6'];

  constructor(
    private modalController: ModalController,
    private householdService: HouseholdService
  ) {}

  ngOnInit() {
    if (this.task) {
      this.taskTitle = this.task.title;
      this.assignedTo = this.task.assignedTo || '';
      this.dueDate = this.task.dueDate || '';
      this.every = this.task.recurrence?.every || null;
      this.rotate = this.task.recurrence?.rotate || false;
    }
    this.initializeComponent();
  }

  private async initializeComponent() {
    // Si pas de members reçus via @Input, les charger
    if (!this.householdMembers || this.householdMembers.length === 0) {
      await this.loadHouseholdMembers();
    }
  }

  async loadHouseholdMembers() {
    const household = await this.householdService.getCurrentHousehold();
    if (household) {
      this.householdMembers = household.members || [];
    }
  }

  getAvatarColor(name: string): string {
    const index = (name || 'U').charCodeAt(0) % this.avatarColors.length;
    return this.avatarColors[index];
  }

  dismiss() {
    this.modalController.dismiss();
  }

  selectPeriod(every: TaskPeriod | null) {
    this.every = every;
    // A recurring task needs a date to count from
    if (every && !this.dueDate) this.dueDate = toIsoDate(new Date());
  }

  get canSave(): boolean {
    return !!this.taskTitle.trim() && !!this.assignedTo && (!this.every || !!this.dueDate);
  }

  save() {
    if (!this.canSave) return;

    const input: TaskInput = {
      title: this.taskTitle.trim(),
      assignedTo: this.assignedTo,
      dueDate: this.dueDate || null,
      recurrence: this.every ? { every: this.every, rotate: this.rotate } : null
    };
    this.modalController.dismiss({ input });
  }
}
