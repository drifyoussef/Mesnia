import { Injectable } from '@angular/core';
import { ApiService } from './api.service';

/** Same keys as the server (backend/src/services/notify.js), which applies them when sending. */
export interface NotificationPrefs {
  push: boolean;
  email: boolean;
  tasks: boolean;
  shopping: boolean;
  calendar: boolean;
  documents: boolean;
  swipe: boolean;
  household: boolean;
  expenses: boolean;
}

/** Settings used to live on the phone only, where they had no effect. */
const LEGACY_STORAGE_KEY = 'wevy_notification_preferences';

/** Notification settings of the account, the same on all its devices. */
@Injectable({
  providedIn: 'root'
})
export class NotificationPrefsService {
  constructor(private api: ApiService) {}

  async get(): Promise<NotificationPrefs> {
    const legacy = this.readLegacy();
    if (legacy) {
      // Choices made on this phone before they were sent to the server: applied once
      const prefs = Object.keys(legacy).length > 0 ? await this.update(legacy) : null;
      localStorage.removeItem(LEGACY_STORAGE_KEY);
      if (prefs) return prefs;
    }
    return (await this.api.getAsync<{ prefs: NotificationPrefs }>('notifications/prefs')).prefs;
  }

  async update(changes: Partial<NotificationPrefs>): Promise<NotificationPrefs> {
    return (await this.api.putAsync<{ prefs: NotificationPrefs }>('notifications/prefs', changes)).prefs;
  }

  /** Only what had been switched off: everything is on by default. */
  private readLegacy(): Partial<NotificationPrefs> | null {
    const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return null;
    try {
      const stored = JSON.parse(raw) as Record<string, unknown>;
      return {
        ...(stored['pushNotifications'] === false ? { push: false } : {}),
        ...(stored['emailNotifications'] === false ? { email: false } : {}),
        ...(stored['taskReminders'] === false ? { tasks: false } : {}),
        ...(stored['swipeReminders'] === false ? { swipe: false } : {}),
        ...(stored['familyUpdates'] === false ? { household: false } : {})
      };
    } catch {
      return {};
    }
  }
}
