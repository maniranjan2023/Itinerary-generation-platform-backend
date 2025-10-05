// src/index.js
require("dotenv").config(); // load environment variables

const express = require("express");
const cors = require("cors");

// Import Prisma client
const prisma = require("./prismaClient");

// Import routers
const tripsRouter = require("./routes/trips");
const activitiesRouter = require("./routes/activities");

const app = express();
const port = process.env.PORT || 4000;

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.use("/api/trips", tripsRouter);
app.use("/api/activities", activitiesRouter);

// Health check endpoint
app.get("/", (req, res) => {
  res.send({ ok: true, now: new Date().toISOString() });
});

// Start server
app.listen(port, () => {
  console.log(`Travel itinerary backend running on http://localhost:${port}`);
});
