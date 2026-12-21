export interface AuthUser {
  id: string;
  email: string;
  displayName: string | null;
  baseCurrency: string;
  timezone: string;
  /** Relative avatar URL, or null when the initial shows instead. */
  avatarUrl?: string | null;
}

export interface AuthResponse {
  accessToken: string;
  user: AuthUser;
}

export interface Credentials {
  email: string;
  password: string;
}

export interface RegisterPayload extends Credentials {
  displayName?: string;
}
