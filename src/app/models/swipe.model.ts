/** Today's swipe session, shared by the household: everyone votes on the same recipes. */
export interface SwipeSession {
  id: string;
  date: string; // YYYY-MM-DD
  /** Goes up each time the household starts over */
  round: number;
  status: 'active' | 'matched';
  recipeIds: string[];
  /** Your own votes only: the others' stay secret until the match */
  myVotes: Record<string, boolean>;
  matchedRecipeId: string | null;
  memberCount: number;
  /** Members who voted on every recipe */
  finishedCount: number;
}

/** A recipe chosen together on a past day. */
export interface SwipeMatch {
  date: string;
  recipeId: string;
}
