import "express-session";

declare module "express-session" {
  interface SessionData {
    oauth?: {
      state: string;
      nonce: string;
      codeVerifier: string;
    };

    calendarOAuth?: {
      state: string;
      codeVerifier: string;
    };

    googleCalendarRefreshToken?: string;

    user?: {
      id: number;
      email: string;
      name?: string;
    };
  }
}
