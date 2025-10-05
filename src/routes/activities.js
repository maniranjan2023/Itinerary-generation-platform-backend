// src/routes/activities.js
const express = require("express");
const router = express.Router();
const prisma = require("../prismaClient");

// Create an activity for a trip
router.post("/", async (req, res) => {
  try {
    const { tripId, title, time, date, dayIndex } = req.body;
    if (!tripId || !title || !date || !dayIndex) {
      return res.status(400).json({ error: "missing required fields" });
    }
    const created = await prisma.activity.create({
      data: {
        tripId,
        title,
        time: time || null,
        date: new Date(date),
        dayIndex
      }
    });
    res.json({ activity: created });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// Update an activity
router.put("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { title, time, date, dayIndex } = req.body;
    const updated = await prisma.activity.update({
      where: { id },
      data: {
        title: title,
        time: time || null,
        date: date ? new Date(date) : undefined,
        dayIndex: dayIndex || undefined
      }
    });
    res.json({ activity: updated });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// Delete an activity
router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    await prisma.activity.delete({ where: { id } });
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
