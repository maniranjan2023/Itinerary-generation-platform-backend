// src/services/gpt.js
const OpenAI = require("openai");
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// utility to ask GPT to produce JSON itinerary
async function generateItinerary({ destination, startDate, endDate, activities }) {
  // activities: array of { title, time? }
  const daysCount = Math.ceil((new Date(endDate) - new Date(startDate)) / (1000 * 60 * 60 * 24)) + 1;
  const systemPrompt = `You are a helpful travel planner. Produce a structured itinerary as JSON.
Constraints:
- Output must be JSON and parsable.
- The top-level value must be an array of day objects.
- Each day object must have: day (number 1..N), date (YYYY-MM-DD), activities (array).
- Each activity must have: title (string) and optional time (string or null).
- Create reasonable schedule distribution of the user's activities across the days provided. If user didn't supply enough activities, suggest common activities for the destination.
Return only the JSON array, no extra commentary.`;

  const userPrompt = `Destination: ${destination}
Start date: ${new Date(startDate).toISOString().split("T")[0]}
End date: ${new Date(endDate).toISOString().split("T")[0]}
Number of days: ${daysCount}
User-provided activities: ${JSON.stringify(activities)}
Please generate a day-by-day itinerary.`;

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4.1", // adjust model to your subscription; fallback to "gpt-4" or "gpt-3.5-turbo" if needed
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      max_tokens: 1200,
      temperature: 0.7,
    });

    // Extract text
    const raw = response.choices?.[0]?.message?.content || response.choices?.[0]?.message?.content;
    // Try to parse JSON even if GPT added backticks or text
    const parsed = parsePossibleJSON(raw);
    return parsed;
  } catch (err) {
    console.error("GPT generation error:", err);
    throw err;
  }
}

function parsePossibleJSON(text) {
  if (!text) return null;
  // remove markdown triple backticks if any
  let cleaned = text.trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/```(?:json)?\s*/, "").replace(/```$/, "");
  }
  // Find first { or [ and last matching
  const first = cleaned.indexOf("[");
  const last = cleaned.lastIndexOf("]");
  if (first !== -1 && last !== -1) {
    const candidate = cleaned.slice(first, last + 1);
    try {
      return JSON.parse(candidate);
    } catch (e) {
      // fallback: try eval (risky) - instead attempt to fix common trailing commas
      const safe = candidate.replace(/,\s*]/g, "]").replace(/,\s*}/g, "}");
      try {
        return JSON.parse(safe);
      } catch (err) {
        console.error("Failed to parse JSON from GPT output", err);
        throw new Error("Failed to parse GPT JSON output");
      }
    }
  }
  throw new Error("No JSON array found in GPT output");
}

module.exports = { generateItinerary };
