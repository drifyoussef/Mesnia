import { Injectable } from '@angular/core';
import { ApiService } from './api.service';
import { SwipeMatch, SwipeSession } from '../models/swipe.model';

/** "What do we eat tonight?": the household's swipe session of the day, kept on the server. */
@Injectable({
  providedIn: 'root'
})
export class SwipeService {
  constructor(private api: ApiService) {}

  /** Today's session (the server creates it on the first visit of the day). */
  async getSession(householdId: string): Promise<SwipeSession> {
    return (await this.api.getAsync<{ session: SwipeSession }>(`swipe/${householdId}/session`)).session;
  }

  /** The answer tells right away if this vote made a match. */
  async vote(householdId: string, recipeId: string, liked: boolean): Promise<SwipeSession> {
    return (await this.api.postAsync<{ session: SwipeSession }>(`swipe/${householdId}/session/vote`, { recipeId, liked })).session;
  }

  /** New round for the whole household: everyone's votes are cleared. */
  async restart(householdId: string): Promise<SwipeSession> {
    return (await this.api.postAsync<{ session: SwipeSession }>(`swipe/${householdId}/session/restart`, {})).session;
  }

  /** Recipes chosen together, most recent first. */
  async getHistory(householdId: string): Promise<SwipeMatch[]> {
    return (await this.api.getAsync<{ history: SwipeMatch[] }>(`swipe/${householdId}/history`)).history || [];
  }
}
