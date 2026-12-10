const bcrypt = require("bcryptjs");
const { randomUUID } = require("node:crypto");
const db = require("./db");

const email = "hello@northstar.events";
const existing = db.prepare("SELECT id FROM organizations WHERE email = ?").get(email);
let organizationId;

if (existing) {
  organizationId = existing.id;
} else {
  organizationId = randomUUID();
  db.prepare(`
    INSERT INTO organizations (id, name, email, phone, password_hash, description)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    organizationId,
    "Northstar Collective",
    email,
    "+1 415 555 0134",
    bcrypt.hashSync("EventForge2026!", 12),
    "A community for people building a more thoughtful future."
  );
}

const eventExists = db.prepare("SELECT id FROM events WHERE slug = ?").get("designing-tomorrow");
if (!eventExists) {
  const date = new Date();
  date.setDate(date.getDate() + 18);
  const eventId = randomUUID();
  const form = [
    { id: "full_name", label: "Full name", type: "text", required: true },
    { id: "email", label: "Email address", type: "email", required: true },
    { id: "organization", label: "Company or organization", type: "text", required: false }
  ];
  const tickets = [
    { id: "general", name: "General admission", description: "A seat in the room, plus all the good conversations.", quantity: 120 }
  ];
  db.prepare(`
    INSERT INTO events (
      id, organization_id, name, slug, description, category, event_date, start_time, end_time,
      venue, mode, organizer_name, contact_email, status, page_json, form_json, tickets_json,
      registration_end, capacity
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    eventId,
    organizationId,
    "Designing tomorrow",
    "designing-tomorrow",
    "An afternoon for the curious minds shaping what comes next.",
    "Design",
    date.toISOString().slice(0, 10),
    "13:00",
    "18:00",
    "The Conservatory, San Francisco",
    "In person",
    "Northstar Collective",
    email,
    "published",
    JSON.stringify({
      headline: "A gathering for people who make things matter.",
      subtitle: "Ideas, intention, and a little optimism.",
      about: "Join designers, founders, and creative thinkers for an afternoon of honest conversations about building a better future.",
      highlights: ["A short, thoughtful program", "Meet your next collaborator", "Coffee and good company"],
      sections: ["about", "schedule", "speakers", "venue", "faq", "contact"],
      accent: "#c5f277"
    }),
    JSON.stringify(form),
    JSON.stringify(tickets),
    date.toISOString().slice(0, 10),
    120
  );
}

console.log(`Demo organization ready: ${email}`);
console.log("Demo password: EventForge2026!");
db.close();
