/** Widgets of the home page, same list as the server (auth.routes.js) */
export type HomeWidgetType = 'tasks' | 'shopping' | 'calendar';

export interface User {
  id: string;
  email: string;
  emailVerified?: boolean;
  displayName: string;
  avatar?: string;
  avatarUrl?: string;
  householdId?: string;
  /** Undefined: never chosen on this account */
  homeWidgets?: HomeWidgetType[];
  createdAt: Date;
  updatedAt: Date;
  preferences?: UserPreferences;
}

export interface UserPreferences {
  dietaryRestrictions?: string[];
  dislikedIngredients?: string[];
  favoriteCategories?: string[];
  notificationsEnabled?: boolean;
  swipeReminders?: boolean;
}

export interface Household {
  id: string;
  name: string;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
  members: HouseholdMember[];
  inviteCode: string;
  inviteLink: string; // URL unique pour partager
  inviteLinkExpiry?: Date; // Expiration du lien
}

export interface HouseholdMember {
  userId: string;
  displayName: string;
  avatarUrl?: string;
  role: 'admin' | 'member';
  joinedAt: Date;
}
