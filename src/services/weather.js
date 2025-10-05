
// src/services/weather.js
require("dotenv").config();
const fetch = require("node-fetch"); // Node <18, remove if Node >= 18

const GEO_BASE = "http://api.openweathermap.org/geo/1.0/direct";
const WEATHER_BASE = "https://api.openweathermap.org/data/2.5/weather";
const OPENWEATHER_KEY = process.env.OPENWEATHER_KEY;

/**
 * Convert city name to latitude and longitude
 */
async function geocodeCity(city) {
  if (!OPENWEATHER_KEY) throw new Error("OPENWEATHER_KEY missing in .env");

  const url = `${GEO_BASE}?q=${encodeURIComponent(city)}&limit=1&appid=${OPENWEATHER_KEY}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Geocoding failed (${res.status} ${res.statusText})`);

  const data = await res.json();
  if (!Array.isArray(data) || data.length === 0) throw new Error(`City "${city}" not found`);

  const loc = data[0];
  return { lat: loc.lat, lon: loc.lon, name: loc.name, country: loc.country };
}

/**
 * Fetch current weather description and temperature
 */
async function fetchWeather(lat, lon) {
  const url = `${WEATHER_BASE}?lat=${lat}&lon=${lon}&units=metric&appid=${OPENWEATHER_KEY}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Weather fetch failed (${res.status} ${res.statusText})`);

  const data = await res.json();
  const temp = data.main?.temp ? Math.round(data.main.temp) : null;
  const description = data.weather?.[0]?.description || "No description available";

  return { temp, description };
}

/**
 * Get weather for each day in a date range
 */
async function getWeatherForDateRange(city, startDate, endDate) {
  const result = {};
  try {
    const { lat, lon } = await geocodeCity(city);
    const weather = await fetchWeather(lat, lon);

    const start = new Date(startDate);
    const end = new Date(endDate);

    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const dateStr = d.toISOString().split("T")[0];
      result[dateStr] = { ...weather }; // includes temp + description
    }
  } catch (err) {
    console.error("Weather service error:", err.message);

    const start = new Date(startDate);
    const end = new Date(endDate);
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const dateStr = d.toISOString().split("T")[0];
      result[dateStr] = { temp: null, description: null };
    }
  }

  return result;
}

module.exports = { getWeatherForDateRange };
