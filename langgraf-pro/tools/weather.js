import axios from "axios";

const getWeatherTool = {
  name: "get_weather",
  description: "Get current weather for a location (city or country)",
  parameters: {
    type: "object",
    properties: {
      location: {
        type: "string",
        description: "City or country name, e.g., Pakistan, Moscow, London",
      },
    },
    required: ["location"],
  },
  execute: async (args) => {
    try {
      const { location } = args;
      const geoRes = await axios.get(
        `https://geocoding-api.open-meteo.com/v1/search?name=${location}&count=1`
      );

      if (!geoRes.data.results || geoRes.data.results.length === 0) {
        return `Could not find location: ${location}`;
      }

      const { latitude, longitude, name, country } = geoRes.data.results[0];
      const weatherRes = await axios.get(
        `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,weather_code,wind_speed_10m&timezone=auto`
      );

      const current = weatherRes.data.current;

      return `Weather in ${name}, ${country}:\n- Temperature: ${current.temperature_2m}°C\n- Wind Speed: ${current.wind_speed_10m} km/h`;
    } catch (error) {
      return `Error fetching weather: ${error.message}`;
    }
  },
};

export default getWeatherTool;
