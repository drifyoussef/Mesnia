export const DAY_LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

export const MONTH_NAMES_FR = [
  'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'
];

export function getMonday(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day; // shift Sunday(0) to the previous Monday
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** "Janvier 2027", or both months for a week across two: "Décembre – Janvier 2027" */
export function weekMonthLabel(monday: Date): string {
  const sunday = new Date(monday);
  sunday.setDate(sunday.getDate() + 6);
  const last = `${MONTH_NAMES_FR[sunday.getMonth()]} ${sunday.getFullYear()}`;
  return monday.getMonth() === sunday.getMonth() ? last : `${MONTH_NAMES_FR[monday.getMonth()]} – ${last}`;
}

export function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
