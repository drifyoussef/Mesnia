// Calendar dates ("YYYY-MM-DD") as the household lives them: in French time, whatever the
// server's own time zone (Render runs in UTC, so "today" would change at 1 or 2 am otherwise).

const TIME_ZONE = 'Europe/Paris';

/** "YYYY-MM-DD" of a moment, in French time. */
function isoDate(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

const todayIso = () => isoDate(new Date());

/** Day arithmetic on "YYYY-MM-DD" strings (done in UTC, where every day lasts 24 h). */
function addDays(iso, days) {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Next occurrence: +1 day, week or month (31 January + 1 month = last day of February). */
function addPeriod(iso, every) {
  if (every === 'day') return addDays(iso, 1);
  if (every === 'week') return addDays(iso, 7);
  const date = new Date(`${iso}T00:00:00Z`);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + 1);
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return date.toISOString().slice(0, 10);
}

/** Whole days from one "YYYY-MM-DD" to another. */
const daysBetween = (fromIso, toIso) =>
  Math.round((new Date(`${toIso}T00:00:00Z`) - new Date(`${fromIso}T00:00:00Z`)) / 86400000);

/** Last day (28-31) of the month of a "YYYY-MM-DD". */
function lastDayOfMonth(iso) {
  const [year, month] = iso.split('-').map(Number);
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Does an event happen on that day? Same rules as occursOn() in the app (calendar-event.model.ts).
 * A monthly event on the 31st falls on the last day of shorter months, a yearly one on
 * 29 February on the 28th.
 * @param {{ date: string, recurrence?: { every: string, until?: string }, excludedDates?: string[] }} event
 */
function occursOn(event, iso) {
  if (!event.recurrence) return event.date === iso;
  if (iso < event.date || (event.recurrence.until && iso > event.recurrence.until)) return false;
  if (event.excludedDates?.includes(iso)) return false;

  const sameDay = () => Number(iso.slice(8)) === Math.min(Number(event.date.slice(8)), lastDayOfMonth(iso));
  switch (event.recurrence.every) {
    case 'day': return true;
    case 'week': return daysBetween(event.date, iso) % 7 === 0;
    case 'month': return sameDay();
    case 'year': return iso.slice(5, 7) === event.date.slice(5, 7) && sameDay();
    default: return false;
  }
}

module.exports = { occursOn, isoDate, todayIso, addDays, addPeriod, daysBetween, TIME_ZONE };
