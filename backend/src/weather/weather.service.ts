import { prisma } from "../lib/prisma";
import { AppError } from "../error-handling/app.error";

type GeocodingResult = {
  name: string;
  lat: number;
  lon: number;
  country: string;
};

type WeatherResponse = {
  name: string;
  sys: {
    country: string;
  };
  weather: {
    main: string;
    desc: string;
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
    const geocodingUrl = new URL("https://api.openweathermap.org/geo/1.0/direct");

    geocodingUrl.searchParams.set("q", action.action_location);
    geocodingUrl.searchParams.set("limit", "1");
    geocodingUrl.searchParams.set("appid", apiKey);

    const geocodingResponse = await fetch(geocodingUrl);

    if (!geocodingResponse.ok) {
      throw new AppError("Failed to retrieve location.", 502);
    }

    const locations = (await geocodingResponse.json()) as GeocodingResult[];

    if (locations.length === 0) {
      throw new AppError("Location not found.", 404);
    }

    const location = locations[0];

    const weatherUrl = new URL("https://api.openweathermap.org/data/2.5/weather");

    weatherUrl.searchParams.set("lat", String(location.lat));
    weatherUrl.searchParams.set("lon", String(location.lon));
    weatherUrl.searchParams.set("units", "metric");
    weatherUrl.searchParams.set("lang", "hr");
    weatherUrl.searchParams.set("appid", apiKey);

    const weatherResponse = await fetch(weatherUrl);

    if (!weatherResponse.ok) {
      throw new AppError("Failed to retrieve weather data.", 502);
    }

    const weather = (await weatherResponse.json()) as WeatherResponse;

    return {
      action: {
        ID_Action: action.ID_Action,
        name: action.name,
        location: action.action_location,
      },
      location: {
        name: location.name,
        country: location.country,
        latitude: location.lat,
        longitude: location.lon,
      },
      weather: {
        description: weather.weather[0]?.desc,
        condition: weather.weather[0]?.main,
        icon: weather.weather[0]?.icon,
        temperature: weather.main.temp,
        feels_like: weather.main.feels_like,
        humidity: weather.main.humidity,
        pressure: weather.main.pressure,
        wind_speed: weather.wind.speed,
      },
    };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError("Weather service unavailable.", 502);
  }
}
