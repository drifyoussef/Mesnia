import { EventPeriod, occursOn } from './calendar-event.model';

/** Same cases as the server's test of its own occursOn() (backend/tests/unit.test.js) */
describe('occursOn', () => {
  const days = (event: Parameters<typeof occursOn>[0], ...isos: string[]) => isos.filter(iso => occursOn(event, iso));
  const every = (period: EventPeriod, until?: string) => ({ every: period, until });

  it('single event: its own day only', () => {
    expect(days({ date: '2027-01-05' }, '2027-01-05', '2027-01-12')).toEqual(['2027-01-05']);
  });

  it('weekly: until its end, without the removed occurrences', () => {
    const event = { date: '2027-01-05', recurrence: every('week', '2027-02-02'), excludedDates: ['2027-01-19'] };
    expect(days(event, '2026-12-29', '2027-01-05', '2027-01-06', '2027-01-12', '2027-01-19', '2027-02-02', '2027-02-09'))
      .toEqual(['2027-01-05', '2027-01-12', '2027-02-02']);
  });

  it('weekly: not shifted by the change to summer time', () => {
    expect(occursOn({ date: '2027-03-22', recurrence: every('week') }, '2027-04-05')).toBeTrue();
  });

  it('monthly on the 31st: last day of shorter months', () => {
    expect(days({ date: '2027-01-31', recurrence: every('month') }, '2027-02-28', '2027-03-28', '2027-03-31', '2027-04-30', '2028-02-28', '2028-02-29'))
      .toEqual(['2027-02-28', '2027-03-31', '2027-04-30', '2028-02-29']);
  });

  it('yearly on 29 February: the 28th in other years', () => {
    expect(days({ date: '2024-02-29', recurrence: every('year') }, '2025-02-28', '2028-02-28', '2028-02-29', '2025-03-01'))
      .toEqual(['2025-02-28', '2028-02-29']);
  });
});
