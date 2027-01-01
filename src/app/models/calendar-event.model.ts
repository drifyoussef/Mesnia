export type EventType = 'rendezvous' | 'reunion' | 'anniversaire' | 'loisir' | 'autre';

export interface EventTypeOption {
  value: EventType;
  label: string;
  color: string;
}

export const EVENT_TYPES: EventTypeOption[] = [
  { value: 'rendezvous', label: 'Rendez-vous', color: '#3B82F6' },
  { value: 'reunion', label: 'Réunion', color: '#EF4444' },
  { value: 'anniversaire', label: 'Anniversaire', color: '#F3A537' },
  { value: 'loisir', label: 'Loisir', color: '#74B39D' },
  { value: 'autre', label: 'Autre', color: '#8B5CF6' },
];

export type EventPeriod = 'day' | 'week' | 'month' | 'year';

export const EVENT_PERIODS: { value: EventPeriod; label: string; text: string }[] = [
  { value: 'day', label: 'Jour', text: 'Tous les jours' },
  { value: 'week', label: 'Semaine', text: 'Chaque semaine' },
  { value: 'month', label: 'Mois', text: 'Chaque mois' },
  { value: 'year', label: 'An', text: 'Chaque année' },
];

export interface EventRecurrence {
  every: EventPeriod;
  /** Last possible day, included (YYYY-MM-DD); absent: no end */
  until?: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  date: string; // ISO date, format YYYY-MM-DD (first occurrence when it repeats)
  time?: string; // HH:mm, optional (all-day event if omitted)
  location?: string;
  type: EventType;
  color: string;
  recurrence?: EventRecurrence;
  /** Occurrences of a recurring event that were removed one by one */
  excludedDates?: string[];
  householdId: string;
  /** userId of the member who added it */
  createdBy?: string;
  /** Their name when they added it (fallback if they have left the household since) */
  createdByName?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateCalendarEventInput {
  title: string;
  date: string;
  time?: string;
  location?: string;
  type: EventType;
  color: string;
  recurrence?: EventRecurrence;
}

const utcTime = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

/**
 * Does the event happen on that day? Same rules as occursOn() on the server (utils/dates.js),
 * which sends the reminders. A monthly event on the 31st falls on the last day of shorter
 * months, a yearly one on 29 February on the 28th.
 */
export function occursOn(event: Pick<CalendarEvent, 'date' | 'recurrence' | 'excludedDates'>, iso: string): boolean {
  const { date, recurrence } = event;
  if (!recurrence) return date === iso;
  if (iso < date || (recurrence.until && iso > recurrence.until)) return false;
  if (event.excludedDates?.includes(iso)) return false;

  const [year, month, day] = iso.split('-').map(Number);
  const lastDay = new Date(year, month, 0).getDate();
  const sameDay = day === Math.min(Number(date.slice(8)), lastDay);
  switch (recurrence.every) {
    case 'day': return true;
    case 'week': return Math.round((utcTime(iso) - utcTime(date)) / 86400000) % 7 === 0;
    case 'month': return sameDay;
    case 'year': return sameDay && iso.slice(5, 7) === date.slice(5, 7);
  }
}
