import { google } from "googleapis";
import { AppError } from "../error-handling/app.error";

interface CalendarEventData {
  title: string;
  description: string;
  location: string;
  actionDate: Date;
  actionTime: Date;
}

export async function createGoogleCalendarEvent(
  refreshToken: string,
  eventData: CalendarEventData,
) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new AppError("Missing Google OAuth configuration", 500);
  }

  if (!refreshToken) {
    throw new AppError("Google Calendar is not connected.", 401);
  }

  const oauth2Client = new google.auth.OAuth2(clientId, clientSecret);

  oauth2Client.setCredentials({
    refresh_token: refreshToken,
  });

  const calendar = google.calendar({
    version: "v3",
    auth: oauth2Client,
  });

  const date = eventData.actionDate.toISOString().slice(0, 10);
  const hours = String(eventData.actionTime.getUTCHours()).padStart(2, "0");
  const minutes = String(eventData.actionTime.getUTCMinutes()).padStart(2, "0");

  const startMinutes = Number(hours) * 60 + Number(minutes);
  const endMinutes = startMinutes + 60;

  const endHours = String(Math.floor(endMinutes / 60) % 24).padStart(2, "0");
  const endMinutesFormatted = String(endMinutes % 60).padStart(2, "0");

  const startDateTime = `${date}T${hours}:${minutes}:00`;
  const endDateTime = `${date}T${endHours}:${endMinutesFormatted}:00`;

  try {
    const response = await calendar.events.insert({
      calendarId: "primary",
      requestBody: {
        summary: eventData.title,
        description: eventData.description,
        location: eventData.location,
        start: {
          dateTime: startDateTime,
          timeZone: "Europe/Zagreb",
        },
        end: {
          dateTime: endDateTime,
          timeZone: "Europe/Zagreb",
        },
        reminders: {
          useDefault: false,
          overrides: [
            {
              method: "popup",
              minutes: 120,
            },
          ],
        },
      },
    });
    return response.data;
  } catch (error) {
    console.error("Google Calendar event creation failed", error);

    throw new AppError("Failed to create Google Calendar event.", 502);
  }
}
