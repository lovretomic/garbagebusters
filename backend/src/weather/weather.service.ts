import { prisma } from "../lib/prisma";
import { AppError } from "../error-handling/app.error";

type ForecastResponse = {
  city: {
    timezone: number;
  };
  list: {
    dt: number;
    weather: {
      main: string;
      description: string;
      icon: string;
    }[];
    main: {
      temp: number;
      feels_like: number;
      humidity: number;
      pressure: number;
    };
    wind: {
      speed: number;
    };
  }[];
};

export async function getActionWeather(actionId: number) {
  const action = await prisma.cleanup_Action.findUnique({
    where: {
      ID_Action: actionId,
    },
    select: {
      ID_Action: true,
      name: true,
      action_location: true,
      action_date: true,
      action_time: true,
      reports: {
        orderBy: {
          ID_Report: "asc",
        },
        take: 1,
        select: {
          GPS_coordinates: true,
        },
      },
    },
  });

  if (!action) {
    throw new AppError("Action not found.", 404);
  }

  const apiKey = process.env.OPENWEATHER_API_KEY;

  if (!apiKey) {
    throw new AppError("Weather API configuration missing.", 500);
  }

  try {
    const coordinates = action.reports[0]?.GPS_coordinates;

    if (!coordinates) {
      throw new AppError("GPS coordinates not found.", 404);
    }

    const parts = coordinates.split(",").map((part) => part.trim());

    if (parts.length !== 2 || parts.some((part) => part === "")) {
      throw new AppError("Invalid GPS coordinates.", 400);
    }

    const [latitude, longitude] = parts.map(Number);

    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      throw new AppError("Invalid GPS coordinates.", 400);
    }
    const weatherUrl = new URL("https://api.openweathermap.org/data/2.5/forecast");

    weatherUrl.searchParams.set("lat", String(latitude));
    weatherUrl.searchParams.set("lon", String(longitude));
    weatherUrl.searchParams.set("units", "metric");
    weatherUrl.searchParams.set("lang", "hr");
    weatherUrl.searchParams.set("appid", apiKey);

    const weatherResponse = await fetch(weatherUrl);

    if (!weatherResponse.ok) {
      throw new AppError("Failed to retrieve weather data.", 502);
    }

    const weather = (await weatherResponse.json()) as ForecastResponse;

    const date = action.action_date;
    const time = action.action_time;

    const year = date.getUTCFullYear();
    const month = date.getUTCMonth();
    const day = date.getUTCDate();

    const hours = time.getUTCHours();
    const minutes = time.getUTCMinutes();

    const timezoneOffset = weather.city.timezone;

    const actionTimestamp = Date.UTC(year, month, day, hours, minutes) / 1000 - timezoneOffset;

    const firstForecast = weather.list[0].dt;
    const lastForecast = weather.list[weather.list.length - 1].dt;

    if (actionTimestamp < firstForecast || actionTimestamp > lastForecast) {
      throw new AppError("Weather forecast is not available for the action date.", 404);
    }

    const selectedForecast = weather.list.reduce((closest, current) =>
      Math.abs(current.dt - actionTimestamp) < Math.abs(closest.dt - actionTimestamp)
        ? current
        : closest,
    );

    return {
      action: {
        ID_Action: action.ID_Action,
        name: action.name,
        location: action.action_location,
      },
      location: {
        name: action.action_location,
        latitude,
        longitude,
      },
      weather: {
        description: selectedForecast.weather[0]?.description,
        condition: selectedForecast.weather[0]?.main,
        icon: selectedForecast.weather[0]?.icon,
        temperature: selectedForecast.main.temp,
        feels_like: selectedForecast.main.feels_like,
        humidity: selectedForecast.main.humidity,
        pressure: selectedForecast.main.pressure,
        wind_speed: selectedForecast.wind.speed,
      },
    };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError("Weather service unavailable.", 502);
  }
}
