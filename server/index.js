require("dotenv").config();

const bcrypt = require("bcryptjs");
const cookieParser = require("cookie-parser");
const express = require("express");
const fs = require("node:fs");
const jwt = require("jsonwebtoken");
const multer = require("multer");
const nodemailer = require("nodemailer");
const { randomUUID } = require("node:crypto");
const path = require("node:path");
const { z } = require("zod");
const db = require("./db");

const app = express();
const port = Number(process.env.PORT || 3000);
const jwtSecret = process.env.JWT_SECRET || "development-only-secret-change-before-deploy";
const isProduction = process.env.NODE_ENV === "production";
const secureCookies = isProduction && process.env.COOKIE_SECURE !== "false";
const uploadDirectory = path.resolve(process.env.UPLOAD_DIR || "./uploads");
const imageExtensions = {
  "image/avif": ".avif",
  "image/gif": ".gif",
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp"
};
fs.mkdirSync(uploadDirectory, { recursive: true });

const imageUpload = multer({
  storage: multer.diskStorage({
    destination: uploadDirectory,
    filename: (_request, file, callback) => callback(null, `${randomUUID()}${imageExtensions[file.mimetype]}`)
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_request, file, callback) => {
    if (!imageExtensions[file.mimetype]) {
      return callback(Object.assign(new Error("Choose a JPG, PNG, GIF, WebP or AVIF image."), { status: 400 }));
    }
    return callback(null, true);
  }
});

const smtpPort = Number(process.env.SMTP_PORT || 587);
const mailTransport = process.env.SMTP_HOST
  ? nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: smtpPort,
    secure: process.env.SMTP_SECURE === "true" || smtpPort === 465,
    auth: process.env.SMTP_USER && process.env.SMTP_PASS
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined
  })
  : null;
const isCalendarDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
};
const dateInput = z.string().refine((value) => !value || isCalendarDate(value), "Enter a valid calendar date.");
const imageUrlInput = z.string().trim().max(1000)
  .refine((value) => !value || /^https?:\/\//i.test(value) || /^\/uploads\/[a-f0-9-]+\.(jpg|png|gif|webp|avif)$/i.test(value), "Choose a public image URL or upload an image.");
const dayBefore = (value) => {
  if (!isCalendarDate(value)) return "";
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
};

if (isProduction && !process.env.JWT_SECRET) {
  throw new Error("JWT_SECRET must be configured in production.");
}

app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use("/uploads", express.static(uploadDirectory, { maxAge: "1d", immutable: true }));

app.post("/api/uploads/image", requireAuth, (request, response, next) => {
  imageUpload.single("image")(request, response, (error) => {
    if (error) return next(error);
    if (!request.file) return response.status(400).json({ error: "Choose an image to upload." });
    return response.status(201).json({ url: `/uploads/${request.file.filename}` });
  });
});

const organizationInput = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().min(7).max(30).regex(/^\+?[\d\s().-]+$/, "Enter a valid phone number.")
    .refine((value) => /\d/.test(value), "Enter a valid phone number."),
  password: z.string().min(8).max(100),
  description: z.string().trim().max(500).optional().default(""),
  logoUrl: imageUrlInput.optional().default("")
});

const fieldInput = z.object({
  id: z.string().min(1).max(80),
  label: z.string().trim().min(1).max(100),
  type: z.enum(["text", "textarea", "email", "phone", "number", "select", "radio", "checkbox", "date"]),
  required: z.boolean(),
  options: z.array(z.string().trim().min(1).max(100)).max(30).optional().default([])
});

const ticketInput = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(200).optional().default(""),
  quantity: z.number().int().min(1).max(100000)
});

const sectionContentInput = z.object({
  heading: z.string().trim().max(160).optional().default(""),
  body: z.string().trim().max(3000).optional().default("")
});

const eventInput = z.object({
  name: z.string().trim().min(3).max(120),
  description: z.string().trim().min(1, "Tell guests what your event is about.").max(3000),
  category: z.string().trim().min(1).max(60).optional().default("Other"),
  eventDate: z.string().refine(isCalendarDate, "Enter a valid event date."),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a start time."),
  endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose an end time."),
  venue: z.string().trim().max(200).optional().default(""),
  mode: z.enum(["In person", "Online", "Hybrid"]),
  organizerName: z.string().trim().min(1, "Enter an organizer name.").max(100),
  contactEmail: z.string().trim().email().max(254),
  status: z.enum(["draft", "published", "closed"]).optional(),
  page: z.object({
    headline: z.string().trim().max(160).optional().default(""),
    subtitle: z.string().trim().max(200).optional().default(""),
    about: z.string().trim().max(3000).optional().default(""),
    highlights: z.array(z.string().trim().min(1).max(160)).max(12).optional().default([]),
    sections: z.array(z.enum(["about", "schedule", "speakers", "sponsors", "venue", "faq", "contact"])).max(7).optional().default(["about", "schedule", "speakers", "venue", "faq", "contact"]),
    sectionContent: z.object({
      about: sectionContentInput.optional(),
      schedule: sectionContentInput.optional(),
      speakers: sectionContentInput.optional(),
      sponsors: sectionContentInput.optional(),
      venue: sectionContentInput.optional(),
      faq: sectionContentInput.optional(),
      contact: sectionContentInput.optional()
    }).optional().default({}),
    accent: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().default("#c5f277"),
    bannerUrl: imageUrlInput.optional().default(""),
    logoUrl: imageUrlInput.optional().default(""),
    font: z.enum(["modern", "classic"]).optional().default("modern")
  }),
  fields: z.array(fieldInput).min(1).max(25),
  tickets: z.array(ticketInput).min(1).max(20),
  registrationStart: dateInput.optional().default(""),
  registrationEnd: dateInput.optional().default(""),
  capacity: z.number().int().min(1).max(100000)
}).superRefine((event, context) => {
  if (new Set(event.fields.map((field) => field.id)).size !== event.fields.length) {
    context.addIssue({ code: "custom", path: ["fields"], message: "Form field identifiers must be unique." });
  }
  if (new Set(event.tickets.map((ticket) => ticket.id)).size !== event.tickets.length) {
    context.addIssue({ code: "custom", path: ["tickets"], message: "Ticket identifiers must be unique." });
  }
  if (event.tickets.reduce((total, ticket) => total + ticket.quantity, 0) > event.capacity) {
    context.addIssue({ code: "custom", path: ["capacity"], message: "Ticket quantities cannot exceed event capacity." });
  }
  const registrationEnd = event.registrationEnd || dayBefore(event.eventDate);
  if (registrationEnd > dayBefore(event.eventDate)) {
    context.addIssue({
      code: "custom",
      path: ["registrationEnd"],
      message: "Registration can close no later than one day before the event."
    });
  }
  if (event.registrationStart && registrationEnd && event.registrationStart > registrationEnd) {
    context.addIssue({ code: "custom", path: ["registrationEnd"], message: "Registration must close after it opens." });
  }
  for (const field of event.fields) {
    if (["select", "radio", "checkbox"].includes(field.type) && field.options.length === 0) {
      context.addIssue({ code: "custom", path: ["fields"], message: `${field.label} needs at least one option.` });
    }
  }
  if (!event.fields.some((field) => field.type === "email" && field.required)) {
    context.addIssue({ code: "custom", path: ["fields"], message: "Add one required email field so participants can receive a confirmation." });
  }
});

const safeOrganization = (organization) => ({
  id: organization.id,
  name: organization.name,
  email: organization.email,
  phone: organization.phone,
  description: organization.description,
  logoUrl: organization.logo_url
});

function createToken(organization) {
  return jwt.sign({ sub: organization.id }, jwtSecret, { expiresIn: "7d" });
}

function setAuthCookie(response, organization) {
  response.cookie("eventforge_session", createToken(organization), {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookies,
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
}

function requireAuth(request, response, next) {
  const token = request.cookies.eventforge_session;
  if (!token) return response.status(401).json({ error: "Please sign in to continue." });
  try {
    const payload = jwt.verify(token, jwtSecret);
    const organization = db.prepare("SELECT * FROM organizations WHERE id = ?").get(payload.sub);
    if (!organization) return response.status(401).json({ error: "Your session is no longer valid." });
    request.organization = organization;
    return next();
  } catch {
    return response.status(401).json({ error: "Your session has expired. Please sign in again." });
  }
}

function findOwnedEvent(eventId, organizationId) {
  return db.prepare("SELECT * FROM events WHERE id = ? AND organization_id = ?").get(eventId, organizationId);
}

function getEventCounts(eventId) {
  return db.prepare(`
    SELECT COUNT(*) AS registrations FROM registrations WHERE event_id = ?
  `).get(eventId);
}

function getParticipantName(participant, fields) {
  const nameField = fields.find((field) => /name/i.test(field.label) && !/(company|organization|school)/i.test(field.label));
  return participant.full_name || participant.name || participant["full-name"]
    || (nameField && participant[nameField.id]) || "New participant";
}

function formatEvent(row) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    category: row.category,
    eventDate: row.event_date,
    startTime: row.start_time,
    endTime: row.end_time,
    venue: row.venue,
    mode: row.mode,
    organizerName: row.organizer_name,
    contactEmail: row.contact_email,
    status: row.status,
    page: JSON.parse(row.page_json),
    fields: JSON.parse(row.form_json),
    tickets: JSON.parse(row.tickets_json),
    registrationStart: row.registration_start,
    registrationEnd: row.registration_end,
    capacity: row.capacity,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function makeSlug(name) {
  const base = name.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "event";
  let slug = base;
  while (db.prepare("SELECT 1 FROM events WHERE slug = ?").get(slug)) {
    slug = `${base}-${Math.random().toString(36).slice(2, 6)}`;
  }
  return slug;
}

function errorMessage(error) {
  if (error instanceof z.ZodError) return error.issues[0]?.message || "Please check your information.";
  if (error.code === "SQLITE_CONSTRAINT_UNIQUE") return "An account with this email already exists.";
  return error.message || "Something went wrong.";
}

app.post("/api/auth/signup", async (request, response, next) => {
  try {
    const input = organizationInput.parse(request.body);
    const organization = {
      id: randomUUID(),
      ...input,
      password_hash: await bcrypt.hash(input.password, 12)
    };
    db.prepare(`
      INSERT INTO organizations (id, name, email, phone, password_hash, description, logo_url)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      organization.id,
      organization.name,
      organization.email,
      organization.phone,
      organization.password_hash,
      organization.description,
      organization.logoUrl
    );
    setAuthCookie(response, organization);
    response.status(201).json({ organization: safeOrganization({ ...organization, logo_url: organization.logoUrl }) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/auth/login", async (request, response, next) => {
  try {
    const credentials = z.object({
      email: z.string().trim().email(),
      password: z.string().min(1)
    }).parse(request.body);
    const organization = db.prepare("SELECT * FROM organizations WHERE email = ? COLLATE NOCASE").get(credentials.email);
    if (!organization || !(await bcrypt.compare(credentials.password, organization.password_hash))) {
      return response.status(401).json({ error: "That email and password don't match." });
    }
    setAuthCookie(response, organization);
    return response.json({ organization: safeOrganization(organization) });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/auth/logout", (_request, response) => {
  response.clearCookie("eventforge_session", {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookies
  });
  response.status(204).end();
});

app.get("/api/auth/me", (request, response) => {
  const token = request.cookies.eventforge_session;
  if (!token) return response.json({ organization: null });
  try {
    const payload = jwt.verify(token, jwtSecret);
    const organization = db.prepare("SELECT * FROM organizations WHERE id = ?").get(payload.sub);
    return response.json({ organization: organization ? safeOrganization(organization) : null });
  } catch {
    return response.json({ organization: null });
  }
});

app.get("/api/dashboard", requireAuth, (request, response) => {
  const organizationId = request.organization.id;
  const counts = db.prepare(`
    SELECT
      COUNT(DISTINCT e.id) AS events,
      SUM(CASE WHEN e.status = 'published' THEN 1 ELSE 0 END) AS active_events,
      (SELECT COUNT(*) FROM registrations r JOIN events owned ON owned.id = r.event_id WHERE owned.organization_id = ?) AS registrations
    FROM events e WHERE e.organization_id = ?
  `).get(organizationId, organizationId);
  const events = db.prepare(`
    SELECT e.*, COUNT(r.id) AS registration_count
    FROM events e LEFT JOIN registrations r ON r.event_id = e.id
    WHERE e.organization_id = ?
    GROUP BY e.id
    ORDER BY e.event_date ASC, e.created_at DESC
  `).all(organizationId);
  const recent = db.prepare(`
    SELECT r.id, r.code, r.ticket_id, r.participant_json, r.created_at,
      e.name AS event_name, e.tickets_json, e.form_json
    FROM registrations r JOIN events e ON e.id = r.event_id
    WHERE e.organization_id = ?
    ORDER BY r.created_at DESC LIMIT 6
  `).all(organizationId).map((registration) => {
    const participant = JSON.parse(registration.participant_json);
    const tickets = JSON.parse(registration.tickets_json);
    const fields = JSON.parse(registration.form_json);
    return {
      id: registration.id,
      code: registration.code,
      name: getParticipantName(participant, fields),
      email: participant.email || "",
      eventName: registration.event_name,
      ticketName: tickets.find((ticket) => ticket.id === registration.ticket_id)?.name || "Ticket",
      createdAt: registration.created_at
    };
  });
  response.json({
    stats: {
      events: counts.events || 0,
      activeEvents: counts.active_events || 0,
      registrations: counts.registrations || 0
    },
    events: events.map((row) => ({
      ...formatEvent(row),
      registrationCount: row.registration_count
    })),
    recent
  });
});

app.get("/api/events", requireAuth, (request, response) => {
  const events = db.prepare(`
    SELECT e.*, COUNT(r.id) AS registration_count
    FROM events e LEFT JOIN registrations r ON r.event_id = e.id
    WHERE e.organization_id = ? GROUP BY e.id
    ORDER BY e.created_at DESC
  `).all(request.organization.id);
  response.json({
    events: events.map((row) => ({ ...formatEvent(row), registrationCount: row.registration_count }))
  });
});

app.post("/api/events", requireAuth, (request, response, next) => {
  try {
    const input = eventInput.parse(request.body);
    input.registrationEnd = input.registrationEnd || dayBefore(input.eventDate);
    const id = randomUUID();
    const slug = makeSlug(input.name);
    db.prepare(`
      INSERT INTO events (
        id, organization_id, name, slug, description, category, event_date, start_time, end_time,
        venue, mode, organizer_name, contact_email, status, page_json, form_json, tickets_json,
        registration_start, registration_end, capacity
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      request.organization.id,
      input.name,
      slug,
      input.description,
      input.category,
      input.eventDate,
      input.startTime,
      input.endTime,
      input.venue,
      input.mode,
      input.organizerName || request.organization.name,
      input.contactEmail,
      input.status || "draft",
      JSON.stringify(input.page),
      JSON.stringify(input.fields),
      JSON.stringify(input.tickets),
      input.registrationStart,
      input.registrationEnd,
      input.capacity
    );
    response.status(201).json({ event: formatEvent(db.prepare("SELECT * FROM events WHERE id = ?").get(id)) });
  } catch (error) {
    next(error);
  }
});

app.get("/api/events/:eventId", requireAuth, (request, response) => {
  const event = findOwnedEvent(request.params.eventId, request.organization.id);
  if (!event) return response.status(404).json({ error: "Event not found." });
  const stats = getEventCounts(event.id);
  return response.json({
    event: { ...formatEvent(event), registrationCount: stats.registrations },
    registrations: getRegistrations(event.id)
  });
});

app.put("/api/events/:eventId", requireAuth, (request, response, next) => {
  try {
    const existing = findOwnedEvent(request.params.eventId, request.organization.id);
    if (!existing) return response.status(404).json({ error: "Event not found." });
    const input = eventInput.parse(request.body);
    input.registrationEnd = input.registrationEnd || dayBefore(input.eventDate);
    db.prepare(`
      UPDATE events SET
        name = ?, description = ?, category = ?, event_date = ?, start_time = ?, end_time = ?,
        venue = ?, mode = ?, organizer_name = ?, contact_email = ?, status = ?,
        page_json = ?, form_json = ?, tickets_json = ?, registration_start = ?,
        registration_end = ?, capacity = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND organization_id = ?
    `).run(
      input.name,
      input.description,
      input.category,
      input.eventDate,
      input.startTime,
      input.endTime,
      input.venue,
      input.mode,
      input.organizerName || request.organization.name,
      input.contactEmail,
      input.status || existing.status,
      JSON.stringify(input.page),
      JSON.stringify(input.fields),
      JSON.stringify(input.tickets),
      input.registrationStart,
      input.registrationEnd,
      input.capacity,
      existing.id,
      request.organization.id
    );
    return response.json({ event: formatEvent(findOwnedEvent(existing.id, request.organization.id)) });
  } catch (error) {
    return next(error);
  }
});

app.delete("/api/events/:eventId", requireAuth, (request, response) => {
  const result = db.prepare("DELETE FROM events WHERE id = ? AND organization_id = ?")
    .run(request.params.eventId, request.organization.id);
  if (!result.changes) return response.status(404).json({ error: "Event not found." });
  return response.status(204).end();
});

function getRegistrations(eventId) {
  return db.prepare(`
    SELECT id, code, ticket_id, participant_json, created_at
    FROM registrations WHERE event_id = ? ORDER BY created_at DESC
  `).all(eventId).map((row) => ({
    id: row.id,
    code: row.code,
    ticketId: row.ticket_id,
    participant: JSON.parse(row.participant_json),
    createdAt: row.created_at
  }));
}

app.get("/api/events/:eventId/registrations.csv", requireAuth, (request, response) => {
  const event = findOwnedEvent(request.params.eventId, request.organization.id);
  if (!event) return response.status(404).json({ error: "Event not found." });
  const registrations = getRegistrations(event.id);
  const tickets = JSON.parse(event.tickets_json);
  const fields = JSON.parse(event.form_json);
  const headers = ["Registration ID", "Ticket", "Registered at", ...fields.map((field) => field.label)];
  const cell = (value) => {
    let text = String(value ?? "").replace(/"/g, '""').replace(/\r?\n/g, " ");
    if (/^[\t\r\n ]*[=+\-@]/.test(text)) text = `'${text}`;
    return `"${text}"`;
  };
  const rows = registrations.map((registration) => [
    registration.code,
    tickets.find((ticket) => ticket.id === registration.ticketId)?.name || "",
    registration.createdAt,
    ...fields.map((field) => {
      const value = registration.participant[field.id];
      return Array.isArray(value) ? value.join(", ") : value;
    })
  ].map(cell).join(","));
  response.setHeader("Content-Type", "text/csv; charset=utf-8");
  response.setHeader("Content-Disposition", `attachment; filename="${event.slug}-participants.csv"`);
  response.send([headers.map(cell).join(","), ...rows].join("\r\n"));
});

function publicEvent(row) {
  const event = formatEvent(row);
  const registrations = db.prepare(`
    SELECT ticket_id, COUNT(*) AS used FROM registrations WHERE event_id = ? GROUP BY ticket_id
  `).all(row.id);
  const counts = new Map(registrations.map((item) => [item.ticket_id, item.used]));
  const total = getEventCounts(row.id).registrations;
  const today = new Date().toISOString().slice(0, 10);
  const tickets = event.tickets.map((ticket) => ({
    ...ticket,
    remaining: Math.max(0, ticket.quantity - (counts.get(ticket.id) || 0))
  }));
  const registrationOpen = row.status === "published"
    && (!row.registration_start || today >= row.registration_start)
    && (!row.registration_end || today <= row.registration_end)
    && today < row.event_date
    && total < row.capacity
    && tickets.some((ticket) => ticket.remaining > 0);
  return {
    ...event,
    registrationOpen,
    remaining: Math.max(0, row.capacity - total),
    tickets
  };
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

async function sendRegistrationConfirmation(event, ticket, answers, registrationId) {
  const emailField = event.fields.find((field) => field.type === "email" && field.required);
  const attendeeEmail = emailField && answers[emailField.id];
  if (!attendeeEmail) {
    return { emailSent: false, emailWarning: "No participant email address was provided." };
  }
  if (!mailTransport || !process.env.SMTP_FROM) {
    return { emailSent: false, emailWarning: "The organizer has not configured confirmation email yet." };
  }

  const subject = `You're registered for ${event.name}`;
  const eventDate = new Date(`${event.eventDate}T12:00:00`).toLocaleDateString("en", {
    month: "long",
    day: "numeric",
    year: "numeric"
  });
  const safeName = escapeHtml(answers.full_name || answers.name || "there");
  const safeEventName = escapeHtml(event.name);
  const safeTicketName = escapeHtml(ticket.name);
  const safeEventDate = escapeHtml(eventDate);
  const safeVenue = escapeHtml(event.venue || event.mode);
  const safeCode = escapeHtml(registrationId);

  await mailTransport.sendMail({
    from: process.env.SMTP_FROM,
    to: attendeeEmail,
    subject,
    text: `Hi ${answers.full_name || answers.name || "there"},\n\nYou're registered for ${event.name}.\n${eventDate} · ${event.venue || event.mode}\nTicket: ${ticket.name}\nRegistration ID: ${registrationId}\n\nWe look forward to seeing you there.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:32px;color:#293128"><p style="color:#718451;font-size:12px;letter-spacing:1px">EVENTFORGE · REGISTRATION CONFIRMED</p><h1 style="font-size:28px">You’re on the list, ${safeName}.</h1><p>You’re registered for <strong>${safeEventName}</strong>.</p><p>${safeEventDate}<br>${safeVenue}<br>Ticket: ${safeTicketName}</p><p style="padding:14px;background:#f4f7ef;border-radius:8px">Registration ID: <strong>${safeCode}</strong></p><p>We look forward to seeing you there.</p></div>`,
    disableFileAccess: true,
    disableUrlAccess: true
  });

  return { emailSent: true, emailWarning: "" };
}

app.get("/api/public/events/:slug", (request, response) => {
  const row = db.prepare("SELECT * FROM events WHERE slug = ?").get(request.params.slug);
  if (!row || row.status === "draft") return response.status(404).json({ error: "This event isn't available." });
  return response.json({ event: publicEvent(row) });
});

app.post("/api/public/events/:slug/register", async (request, response, next) => {
  try {
    const row = db.prepare("SELECT * FROM events WHERE slug = ?").get(request.params.slug);
    if (!row || row.status === "draft") return response.status(404).json({ error: "This event isn't accepting registrations." });
    const event = publicEvent(row);
    if (!event.registrationOpen) return response.status(409).json({ error: "Registration is currently closed." });
    const input = z.object({
      ticketId: z.string().min(1),
      answers: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]))
    }).parse(request.body);
    const ticket = event.tickets.find((item) => item.id === input.ticketId);
    if (!ticket) return response.status(400).json({ error: "Choose an available ticket category." });
    if (ticket.remaining < 1) return response.status(409).json({ error: "This ticket category is sold out." });

    const fields = event.fields;
    for (const field of fields) {
      const value = input.answers[field.id];
      const empty = value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);
      if (field.required && empty) return response.status(400).json({ error: `${field.label} is required.` });
      if (empty) continue;
      const stringValue = Array.isArray(value) ? value.join(", ") : String(value);
      if (field.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(stringValue)) {
        return response.status(400).json({ error: `Enter a valid ${field.label.toLowerCase()}.` });
      }
      if (field.type === "phone" && !/^\+?[\d\s().-]{7,20}$/.test(stringValue)) {
        return response.status(400).json({ error: `Enter a valid ${field.label.toLowerCase()}.` });
      }
      if (field.type === "number" && (stringValue.trim() === "" || !Number.isFinite(Number(stringValue)))) {
        return response.status(400).json({ error: `Enter a valid number for ${field.label}.` });
      }
      if (field.type === "date" && !isCalendarDate(stringValue)) {
        return response.status(400).json({ error: `Enter a valid date for ${field.label}.` });
      }
      if (["select", "radio"].includes(field.type) && !field.options.includes(stringValue)) {
        return response.status(400).json({ error: `Choose a valid option for ${field.label}.` });
      }
      if (field.type === "checkbox" && (!Array.isArray(value) || value.some((option) => !field.options.includes(option)))) {
        return response.status(400).json({ error: `Choose valid options for ${field.label}.` });
      }
    }

    const register = db.transaction(() => {
      const current = db.prepare("SELECT * FROM events WHERE id = ?").get(row.id);
      const currentEvent = publicEvent(current);
      const currentTicket = currentEvent.tickets.find((item) => item.id === input.ticketId);
      if (!currentEvent.registrationOpen || !currentTicket || currentTicket.remaining < 1) {
        throw Object.assign(new Error("This ticket is no longer available. Please refresh and try again."), { status: 409 });
      }
      const id = randomUUID();
      const code = `EF-${randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`;
      db.prepare(`
        INSERT INTO registrations (id, event_id, ticket_id, code, participant_json)
        VALUES (?, ?, ?, ?, ?)
      `).run(id, row.id, input.ticketId, code, JSON.stringify(input.answers));
      return code;
    });

    const registrationId = register();
    let emailResult;
    try {
      emailResult = await sendRegistrationConfirmation(event, ticket, input.answers, registrationId);
    } catch (error) {
      console.error("Registration confirmation email failed.", error);
      emailResult = {
        emailSent: false,
        emailWarning: "Your registration is saved, but the confirmation email could not be sent."
      };
    }
    return response.status(201).json({ registrationId, ...emailResult });
  } catch (error) {
    return next(error);
  }
});

if (isProduction) {
  const clientPath = path.join(__dirname, "..", "dist");
  app.use(express.static(clientPath));
  app.get("*", (_request, response) => response.sendFile(path.join(clientPath, "index.html")));
}

app.use((error, _request, response, _next) => {
  const status = error instanceof multer.MulterError
    ? error.code === "LIMIT_FILE_SIZE" ? 413 : 400
    : error.status || (error instanceof z.ZodError ? 400 : 500);
  const resolvedStatus = error.code === "SQLITE_CONSTRAINT_UNIQUE" ? 409 : status;
  if (resolvedStatus >= 500) console.error(error);
  response.status(resolvedStatus).json({ error: resolvedStatus === 500 ? "Something went wrong. Please try again." : errorMessage(error) });
});

app.listen(port, () => {
  console.log(`EventForge API listening on http://localhost:${port}`);
});
