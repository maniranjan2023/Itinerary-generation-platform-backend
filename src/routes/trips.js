// src/routes/trips.js
const express = require("express");
const router = express.Router();
const prisma = require("../prismaClient");
const { generateItinerary } = require("../services/gpt");
const { getWeatherForDateRange } = require("../services/weather");

// dynamic import of uuid for CommonJS
let uuidv4;
async function getUuid() {
  if (!uuidv4) {
    const { v4 } = await import("uuid");
    uuidv4 = v4;
  }
  return uuidv4();
}

// Create a new trip and generate itinerary with GPT
router.post("/", async (req, res) => {
  try {
    const { name, destination, startDate, endDate, activities } = req.body;
    if (!name || !destination || !startDate || !endDate) {
      return res.status(400).json({ error: "missing required fields" });
    }

    // Generate shareToken
    const shareToken = await getUuid();

    // Save basic trip
    const trip = await prisma.trip.create({
      data: {
        name,
        destination,
        startDate: new Date(startDate),
        endDate: new Date(endDate),
        shareToken
      }
    });

    // Generate itinerary using GPT
    const gptIt = await generateItinerary({
      destination,
      startDate,
      endDate,
      activities: activities || []
    });

    // Create activities
    for (const dayObj of gptIt) {
      const day = dayObj.day;
      const dateStr = dayObj.date;
      const acts = dayObj.activities || [];
      for (const a of acts) {
        await prisma.activity.create({
          data: {
            title: a.title,
            time: a.time || null,
            date: new Date(dateStr),
            dayIndex: day,
            tripId: trip.id
          }
        });
      }
    }

    const result = await prisma.trip.findUnique({
      where: { id: trip.id },
      include: { activities: true }
    });

    res.json({ trip: result });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "internal error", details: err.message });
  }
});

// List trips
router.get("/", async (req, res) => {
  try {
    const trips = await prisma.trip.findMany({
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { activities: true } } }
    });
    res.json({ trips });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get trip by id with activities grouped by day + weather
router.get("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const trip = await prisma.trip.findUnique({
      where: { id },
      include: { activities: { orderBy: { date: "asc" } } }
    });
    if (!trip) return res.status(404).json({ error: "Trip not found" });

    // Group activities by dayIndex
    const grouped = {};
    for (const a of trip.activities) {
      const dateStr = a.date.toISOString().split("T")[0];
      if (!grouped[a.dayIndex]) grouped[a.dayIndex] = { day: a.dayIndex, date: dateStr, activities: [] };
      grouped[a.dayIndex].activities.push({
        id: a.id,
        title: a.title,
        time: a.time,
        date: dateStr
      });
    }
    const days = Object.values(grouped).sort((x, y) => x.day - y.day);

    // Fetch weather map
    const weatherMap = await getWeatherForDateRange(trip.destination, trip.startDate, trip.endDate);
    const daysWithWeather = days.map(d => {
      const weather = weatherMap[d.date] || { temp: null, description: null };
      return { ...d, weather };
    });

    res.json({
      trip: {
        id: trip.id,
        name: trip.name,
        destination: trip.destination,
        startDate: trip.startDate,
        endDate: trip.endDate,
        shareToken: trip.shareToken,
        days: daysWithWeather
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// Regenerate itinerary (recreate activities)
router.post("/:id/regenerate", async (req, res) => {
  try {
    const { id } = req.params;
    const { useExistingActivities = true } = req.body;
    const trip = await prisma.trip.findUnique({ where: { id }, include: { activities: true } });
    if (!trip) return res.status(404).json({ error: "Trip not found" });

    let activities = [];
    if (useExistingActivities) activities = trip.activities.map(a => ({ title: a.title, time: a.time }));

    const gptIt = await generateItinerary({
      destination: trip.destination,
      startDate: trip.startDate,
      endDate: trip.endDate,
      activities
    });

    // Delete old activities
    await prisma.activity.deleteMany({ where: { tripId: trip.id } });

    // Create new activities
    for (const dayObj of gptIt) {
      const day = dayObj.day;
      const dateStr = dayObj.date;
      const acts = dayObj.activities || [];
      for (const a of acts) {
        await prisma.activity.create({
          data: {
            title: a.title,
            time: a.time || null,
            date: new Date(dateStr),
            dayIndex: day,
            tripId: trip.id
          }
        });
      }
    }

    const refreshed = await prisma.trip.findUnique({ where: { id }, include: { activities: true } });
    res.json({ trip: refreshed });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// Public shared view by token
router.get("/share/token/:token", async (req, res) => {
  try {
    const { token } = req.params;
    const trip = await prisma.trip.findUnique({ where: { shareToken: token }, include: { activities: true } });
    if (!trip) return res.status(404).json({ error: "Shared trip not found" });

    // Group activities
    const grouped = {};
    for (const a of trip.activities) {
      const dateStr = a.date.toISOString().split("T")[0];
      if (!grouped[a.dayIndex]) grouped[a.dayIndex] = { day: a.dayIndex, date: dateStr, activities: [] };
      grouped[a.dayIndex].activities.push({
        id: a.id,
        title: a.title,
        time: a.time,
        date: dateStr
      });
    }
    const days = Object.values(grouped).sort((x, y) => x.day - y.day);

    // Attach weather
    const weatherMap = await getWeatherForDateRange(trip.destination, trip.startDate, trip.endDate);
    const daysWithWeather = days.map(d => {
      const weather = weatherMap[d.date] || { temp: null, description: null };
      return { ...d, weather };
    });

    res.json({
      trip: {
        id: trip.id,
        name: trip.name,
        destination: trip.destination,
        startDate: trip.startDate,
        endDate: trip.endDate,
        days: daysWithWeather
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
