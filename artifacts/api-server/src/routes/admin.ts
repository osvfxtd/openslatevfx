import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import { db, contactMessagesTable, jobOpeningsTable, jobApplicationsTable, siteSettingsTable, projectsTable, servicesTable, auditLogsTable, notificationEmailsTable } from "@workspace/db";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { count, eq, desc, gte, sql, inArray } from "drizzle-orm";
import rateLimit from "express-rate-limit";

const router: IRouter = Router();

const JWT_SECRET = process.env.JWT_SECRET;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const TOKEN_EXPIRY = "2h";
const TOKEN_EXPIRY_SECONDS = 2 * 60 * 60;

/* Refuse to start in production without required secrets. In development,
   fall back to a random per-process secret so there is never a guessable
   hardcoded value — tokens are simply invalidated on every server restart. */
if (process.env.NODE_ENV === "production") {
  if (!JWT_SECRET) throw new Error("FATAL: JWT_SECRET environment variable is required in production.");
  if (!ADMIN_PASSWORD) throw new Error("FATAL: ADMIN_PASSWORD environment variable is required in production.");
} else {
  if (!JWT_SECRET) console.warn("⚠  JWT_SECRET not set — using a random per-process secret (tokens reset on restart). Set JWT_SECRET before going to production.");
  if (!ADMIN_PASSWORD) console.warn("⚠  ADMIN_PASSWORD not set — DB password or env fallback will be used. Set ADMIN_PASSWORD before going to production.");
}

// In development: use a random UUID generated once at startup. This is
// unguessable and safely invalidates all dev tokens on every server restart.
// In production: JWT_SECRET is guaranteed to be set by the check above.
const effectiveJwtSecret = JWT_SECRET ?? crypto.randomUUID();
// Use a random UUID fallback so a missing ADMIN_PASSWORD always produces an
// unguessable value — login is effectively disabled rather than open.
const effectiveAdminPassword = ADMIN_PASSWORD ?? crypto.randomUUID();
if (process.env.NODE_ENV !== "production" && !ADMIN_PASSWORD) {
  console.warn("⚠  ADMIN_PASSWORD not set — login is effectively disabled (random password). Set ADMIN_PASSWORD to enable login.");
}

const ADMIN_PW_SETTING_KEY = "admin_password_hash";

async function verifyAdminPassword(candidate: string): Promise<boolean> {
  try {
    const [row] = await db.select().from(siteSettingsTable).where(eq(siteSettingsTable.key, ADMIN_PW_SETTING_KEY));
    if (row?.value) {
      return bcrypt.compare(candidate, row.value);
    }
  } catch (err) {
    console.error("[verifyAdminPassword] DB error, falling back to env password:", err);
  }
  return candidate === effectiveAdminPassword;
}

function getClientIp(req: Request): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (forwarded) return String(forwarded).split(",")[0].trim();
  return req.socket?.remoteAddress ?? "unknown";
}

function parseCookieToken(req: Request): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(";")) {
    const eqIdx = part.indexOf("=");
    if (eqIdx === -1) continue;
    if (part.slice(0, eqIdx).trim() === "admin_token") {
      return decodeURIComponent(part.slice(eqIdx + 1).trim());
    }
  }
  return null;
}

// ── Server-side login lockout ─────────────────────────────────────────────────
const LOCKOUT_FAIL_KEY = "login_failed_count";
const LOCKOUT_UNTIL_KEY = "login_locked_until";
const LOCKOUT_MAX_ATTEMPTS = 10;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

async function getLockoutState(): Promise<{ failCount: number; lockedUntil: number }> {
  try {
    const rows = await db.select().from(siteSettingsTable)
      .where(inArray(siteSettingsTable.key, [LOCKOUT_FAIL_KEY, LOCKOUT_UNTIL_KEY]));
    let failCount = 0, lockedUntil = 0;
    for (const row of rows) {
      if (row.key === LOCKOUT_FAIL_KEY) failCount = parseInt(row.value, 10) || 0;
      if (row.key === LOCKOUT_UNTIL_KEY) lockedUntil = parseInt(row.value, 10) || 0;
    }
    return { failCount, lockedUntil };
  } catch {
    return { failCount: 0, lockedUntil: 0 };
  }
}

async function recordLoginFailure(currentFailCount: number): Promise<void> {
  const newCount = currentFailCount + 1;
  try {
    await db.insert(siteSettingsTable)
      .values({ key: LOCKOUT_FAIL_KEY, value: String(newCount), label: "Login Failed Count" })
      .onConflictDoUpdate({ target: siteSettingsTable.key, set: { value: String(newCount), updated_at: new Date() } });
    if (newCount >= LOCKOUT_MAX_ATTEMPTS) {
      const until = String(Date.now() + LOCKOUT_DURATION_MS);
      await db.insert(siteSettingsTable)
        .values({ key: LOCKOUT_UNTIL_KEY, value: until, label: "Login Locked Until" })
        .onConflictDoUpdate({ target: siteSettingsTable.key, set: { value: until, updated_at: new Date() } });
    }
  } catch (err) {
    console.error("[recordLoginFailure]", err);
  }
}

async function resetLoginLockout(): Promise<void> {
  try {
    for (const [k, l] of [[LOCKOUT_FAIL_KEY, "Login Failed Count"], [LOCKOUT_UNTIL_KEY, "Login Locked Until"]] as const) {
      await db.insert(siteSettingsTable)
        .values({ key: k, value: "0", label: l })
        .onConflictDoUpdate({ target: siteSettingsTable.key, set: { value: "0", updated_at: new Date() } });
    }
  } catch (err) {
    console.error("[resetLoginLockout]", err);
  }
}

async function logAudit(
  action: string,
  details: Record<string, unknown> | null,
  req?: Request
): Promise<void> {
  try {
    await db.insert(auditLogsTable).values({
      action,
      actor: "admin",
      ip_address: req ? getClientIp(req) : null,
      details: details ?? null,
    });
  } catch (err) {
    console.error("Audit log failed:", err);
  }
}

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many login attempts. Please try again later." },
  skipSuccessfulRequests: true,
});

const authSchema = z.object({
  password: z.string().min(1, "Password is required"),
});

router.post("/auth", authLimiter, async (req, res) => {
  const parsed = authSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Password is required" });
    return;
  }

  // Check server-side lockout before attempting verification
  const { failCount, lockedUntil } = await getLockoutState();
  if (lockedUntil > Date.now()) {
    const secsLeft = Math.ceil((lockedUntil - Date.now()) / 1000);
    res.status(429).json({ error: `Account locked. Try again in ${Math.ceil(secsLeft / 60)} minute(s).` });
    return;
  }

  const valid = await verifyAdminPassword(parsed.data.password);
  if (!valid) {
    await recordLoginFailure(failCount);
    await logAudit("login_failure", { reason: "Invalid password" }, req);
    res.status(401).json({ error: "Invalid password" });
    return;
  }

  await resetLoginLockout();
  await logAudit("login_success", null, req);

  const token = jwt.sign({ role: "admin" }, effectiveJwtSecret, { expiresIn: TOKEN_EXPIRY });

  // Set HttpOnly cookie — JS cannot access it, eliminating the XSS token-theft vector
  res.cookie("admin_token", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: TOKEN_EXPIRY_SECONDS * 1000,
    path: "/",
  });

  res.json({ token, expiresIn: TOKEN_EXPIRY_SECONDS });
});

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  // 1. Try HttpOnly cookie (set by POST /auth — not accessible to JS)
  const cookieToken = parseCookieToken(req);
  if (cookieToken) {
    try {
      jwt.verify(cookieToken, effectiveJwtSecret, { algorithms: ["HS256"] });
      next();
      return;
    } catch {
      // Cookie present but expired or invalid — fall through to check Bearer
    }
  }

  // 2. Try Authorization: Bearer header (in-memory token held by the SPA)
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    res.status(401).json({ error: "Authorization required" });
    return;
  }
  const token = authHeader.slice(7);
  try {
    jwt.verify(token, effectiveJwtSecret, { algorithms: ["HS256"] });
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
  }
}

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._\-]/g, "_").slice(0, 200);
}


const verifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many verification requests. Please try again later." },
});

router.get("/verify", verifyLimiter, (req, res) => {
  // 1. Try HttpOnly cookie — if valid, issue a fresh in-memory JWT so the SPA
  //    can restore its auth state after a hard page refresh without re-login.
  const cookieToken = parseCookieToken(req);
  if (cookieToken) {
    try {
      jwt.verify(cookieToken, effectiveJwtSecret, { algorithms: ["HS256"] });
      const freshToken = jwt.sign({ role: "admin" }, effectiveJwtSecret, { expiresIn: TOKEN_EXPIRY });
      res.json({ ok: true, token: freshToken, expiresIn: TOKEN_EXPIRY_SECONDS });
      return;
    } catch {
      // Cookie expired or tampered — fall through
    }
  }

  // 2. Try Authorization: Bearer header
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    try {
      jwt.verify(authHeader.slice(7), effectiveJwtSecret, { algorithms: ["HS256"] });
      res.json({ ok: true });
      return;
    } catch {}
  }

  res.status(401).json({ error: "Not authenticated" });
});

router.post("/logout", (_req, res) => {
  res.clearCookie("admin_token", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
  });
  res.json({ ok: true });
});

const changePasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many password change attempts. Please try again later." },
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z.string().min(8, "New password must be at least 8 characters"),
});

router.post("/change-password", requireAuth, changePasswordLimiter, async (req, res) => {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.errors[0]?.message ?? "Invalid input" });
    return;
  }

  const valid = await verifyAdminPassword(parsed.data.currentPassword);
  if (!valid) {
    await logAudit("password_change_failure", { reason: "Incorrect current password" }, req);
    res.status(401).json({ error: "Current password is incorrect" });
    return;
  }

  const hash = await bcrypt.hash(parsed.data.newPassword, 12);
  await db
    .insert(siteSettingsTable)
    .values({ key: ADMIN_PW_SETTING_KEY, value: hash, label: "Admin Password Hash" })
    .onConflictDoUpdate({ target: siteSettingsTable.key, set: { value: hash, updated_at: new Date() } });

  await logAudit("password_changed", null, req);
  res.json({ ok: true });
});

const pageQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

router.get("/messages/export/csv", requireAuth, async (req, res) => {
  const messages = await db.select().from(contactMessagesTable).orderBy(desc(contactMessagesTable.created_at));

  /* CSV injection prevention: strip leading formula-trigger characters
     (=, +, -, @, tab, carriage-return) that Excel/Sheets would execute. */
  const escape = (v: string | null | undefined) => {
    if (v == null) return "";
    const str = String(v).replace(/^[=+\-@\t\r]+/, "");
    if (str.includes('"') || str.includes(",") || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const PROJECT_LABELS: Record<string, string> = {
    film_tv: "Film & TV",
    advertising: "Advertising & Brand",
    ai: "Generative AI",
    unreal: "Unreal Previz & Post Viz",
    web_series: "Web Series",
  };

  const headers = ["ID", "Name", "Email", "Mobile", "Company", "Project Type", "Message", "Read", "Received At"];
  const rows = messages.map((m) => [
    m.id,
    escape(m.name),
    escape(m.email),
    escape(m.mobile),
    escape(m.company),
    escape(m.project_type ? (PROJECT_LABELS[m.project_type] ?? m.project_type) : ""),
    escape(m.message),
    m.is_read ? "Yes" : "No",
    new Date(m.created_at).toISOString(),
  ].join(","));

  const csv = [headers.join(","), ...rows].join("\n");
  const filename = `inquiries_${new Date().toISOString().slice(0, 10)}.csv`;

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  // nosemgrep: javascript.express.security.audit.xss.direct-response-write
  // All user values are CSV-escaped above; endpoint is behind requireAuth.
  res.send(csv);
});

router.get("/messages", requireAuth, async (req, res) => {
  const parsed = pageQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid query parameters" });
    return;
  }

  const { page, limit } = parsed.data;
  const offset = (page - 1) * limit;

  const [data, totalResult] = await Promise.all([
    db.select().from(contactMessagesTable).limit(limit).offset(offset).orderBy(desc(contactMessagesTable.created_at)),
    db.select({ count: count() }).from(contactMessagesTable),
  ]);

  const total = totalResult[0]?.count ?? 0;
  res.json({
    data,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  });
});

const markReadSchema = z.object({
  is_read: z.boolean(),
});

router.patch("/messages/:id/read", requireAuth, async (req, res) => {
  const id = parseInt(String(req.params.id), 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const parsed = markReadSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "is_read (boolean) required" }); return; }

  const [updated] = await db
    .update(contactMessagesTable)
    .set({ is_read: parsed.data.is_read })
    .where(eq(contactMessagesTable.id, id))
    .returning();

  if (!updated) { res.status(404).json({ error: "Message not found" }); return; }
  res.json(updated);
});

router.delete("/messages/:id", requireAuth, async (req, res) => {
  const id = parseInt(String(req.params.id), 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const [deleted] = await db
    .delete(contactMessagesTable)
    .where(eq(contactMessagesTable.id, id))
    .returning();

  if (!deleted) { res.status(404).json({ error: "Message not found" }); return; }
  await logAudit("message_deleted", { message_id: id, sender: deleted.name, email: deleted.email }, req);
  res.status(204).end();
});

const jobSchema = z.object({
  title: z.string().min(1, "Title is required"),
  department: z.string().min(1, "Department is required"),
  location: z.string().min(1, "Location is required"),
  type: z.string().min(1, "Type is required"),
  description: z.string().min(1, "Description is required"),
  responsibilities: z.array(z.string()).default([]),
  skills_required: z.array(z.string()).default([]),
  is_active: z.boolean().default(true),
});

router.get("/jobs", requireAuth, async (_req, res) => {
  const jobs = await db.select().from(jobOpeningsTable).orderBy(desc(jobOpeningsTable.created_at));
  res.json(jobs);
});

router.post("/jobs", requireAuth, async (req, res) => {
  const parsed = jobSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Validation failed", details: parsed.error.flatten() });
    return;
  }

  const [job] = await db.insert(jobOpeningsTable).values(parsed.data).returning();
  res.status(201).json(job);
});

router.put("/jobs/:id", requireAuth, async (req, res) => {
  const id = parseInt(String(req.params.id), 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid job ID" });
    return;
  }

  const parsed = jobSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Validation failed", details: parsed.error.flatten() });
    return;
  }

  const [job] = await db.update(jobOpeningsTable)
    .set({ ...parsed.data, updated_at: new Date() })
    .where(eq(jobOpeningsTable.id, id))
    .returning();

  if (!job) {
    res.status(404).json({ error: "Job not found" });
    return;
  }

  res.json(job);
});

router.delete("/jobs/:id", requireAuth, async (req, res) => {
  const id = parseInt(String(req.params.id), 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid job ID" });
    return;
  }

  const job = await db.transaction(async (tx) => {
    await tx.delete(jobApplicationsTable).where(eq(jobApplicationsTable.job_id, id));
    const [deleted] = await tx.delete(jobOpeningsTable).where(eq(jobOpeningsTable.id, id)).returning();
    return deleted;
  });

  if (!job) {
    res.status(404).json({ error: "Job not found" });
    return;
  }

  await logAudit("job_deleted", { job_id: id, title: job.title, department: job.department }, req);
  res.json({ message: "Job deleted successfully" });
});

router.get("/applications", requireAuth, async (req, res) => {
  const jobIdParam = req.query.job_id ? parseInt(req.query.job_id as string, 10) : undefined;

  const applications = jobIdParam
    ? await db.select().from(jobApplicationsTable).where(eq(jobApplicationsTable.job_id, jobIdParam)).orderBy(desc(jobApplicationsTable.created_at))
    : await db.select().from(jobApplicationsTable).orderBy(desc(jobApplicationsTable.created_at));

  const result = applications.map(a => ({
    ...a,
    resume_data: undefined,
  }));

  res.json(result);
});

router.get("/applications/export/csv", requireAuth, async (req, res) => {
  const jobIdParam = req.query.job_id ? parseInt(req.query.job_id as string, 10) : undefined;

  const applications = jobIdParam && !isNaN(jobIdParam)
    ? await db.select().from(jobApplicationsTable).where(eq(jobApplicationsTable.job_id, jobIdParam)).orderBy(desc(jobApplicationsTable.created_at))
    : await db.select().from(jobApplicationsTable).orderBy(desc(jobApplicationsTable.created_at));

  const jobs = await db.select().from(jobOpeningsTable);
  const jobMap = new Map(jobs.map((j) => [j.id, j]));

  const escape = (v: string | null | undefined) => {
    if (v == null) return "";
    const str = String(v).replace(/^[=+\-@\t\r]+/, "");
    if (str.includes('"') || str.includes(",") || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headers = ["ID", "Name", "Email", "Phone", "Job Title", "Department", "Showreel Link", "Resume Filename", "Notice Period", "Applied At"];
  const rows = applications.map((a) => {
    const job = jobMap.get(a.job_id);
    return [
      a.id,
      escape(a.name),
      escape(a.email),
      escape(a.phone),
      escape(job?.title),
      escape(job?.department),
      escape(a.showreel_link),
      escape(a.resume_filename),
      escape(a.notice_period),
      new Date(a.created_at).toISOString(),
    ].join(",");
  });

  const csv = [headers.join(","), ...rows].join("\n");
  const jobSlug = jobIdParam && !isNaN(jobIdParam) ? `_job${jobIdParam}` : "";
  const filename = `applications${jobSlug}_${new Date().toISOString().slice(0, 10)}.csv`;

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  // nosemgrep: javascript.express.security.audit.xss.direct-response-write
  // All user values are CSV-escaped above; endpoint is behind requireAuth.
  res.send(csv);
});

router.patch("/applications/:id/read", requireAuth, async (req, res) => {
  const id = parseInt(String(req.params.id), 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid application ID" }); return; }
  const parsed = z.object({ is_read: z.boolean() }).safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "is_read (boolean) required" }); return; }
  const [updated] = await db.update(jobApplicationsTable).set({ is_read: parsed.data.is_read }).where(eq(jobApplicationsTable.id, id)).returning();
  if (!updated) { res.status(404).json({ error: "Application not found" }); return; }
  res.json(updated);
});

router.delete("/applications/:id", requireAuth, async (req, res) => {
  const id = parseInt(String(req.params.id), 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid application ID" }); return; }
  const [deleted] = await db.delete(jobApplicationsTable).where(eq(jobApplicationsTable.id, id)).returning();
  if (!deleted) { res.status(404).json({ error: "Application not found" }); return; }
  await logAudit("application_deleted", { application_id: id, name: deleted.name, email: deleted.email }, req);
  res.status(204).end();
});

router.post("/applications/bulk", requireAuth, async (req, res) => {
  const parsed = z.object({
    ids: z.array(z.number().int()).min(1),
    action: z.enum(["delete", "mark_read", "mark_unread"]),
  }).safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Invalid payload" }); return; }
  const { ids, action } = parsed.data;
  if (action === "delete") {
    await db.delete(jobApplicationsTable).where(inArray(jobApplicationsTable.id, ids));
    await logAudit("applications_bulk_deleted", { count: ids.length, ids }, req);
  } else {
    const is_read = action === "mark_read";
    await db.update(jobApplicationsTable).set({ is_read }).where(inArray(jobApplicationsTable.id, ids));
  }
  res.json({ ok: true, affected: ids.length });
});

router.get("/applications/:id/resume", requireAuth, async (req, res) => {
  const id = parseInt(String(req.params.id), 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid application ID" });
    return;
  }

  const [app] = await db.select().from(jobApplicationsTable).where(eq(jobApplicationsTable.id, id));
  if (!app || !app.resume_data) {
    res.status(404).json({ error: "Resume not found" });
    return;
  }

  const allowedMimetypes = ["application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];
  const mimetype = app.resume_mimetype ?? "application/octet-stream";
  const safeFilename = sanitizeFilename(app.resume_filename ?? "resume");

  if (!allowedMimetypes.includes(mimetype) && mimetype !== "application/octet-stream") {
    res.status(400).json({ error: "Invalid file type" });
    return;
  }

  const buffer = Buffer.from(app.resume_data, "base64");
  res.setHeader("Content-Type", mimetype);
  res.setHeader("Content-Disposition", `attachment; filename="${safeFilename}"`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.send(buffer);
});

// Keys that must never be returned to the client even for authenticated admins
const SENSITIVE_SETTING_KEYS = new Set([
  "admin_password_hash",
  "login_failed_count",
  "login_locked_until",
]);

router.get("/settings", requireAuth, async (_req, res) => {
  const rows = await db.select().from(siteSettingsTable).orderBy(siteSettingsTable.key);
  const settings: Record<string, string> = {};
  for (const row of rows) {
    if (!SENSITIVE_SETTING_KEYS.has(row.key)) {
      settings[row.key] = row.value;
    }
  }
  res.json(settings);
});

const settingUpdateSchema = z.object({
  value: z.string(),
  label: z.string().optional(),
});

// Allowlist of keys the admin UI is permitted to write.
// Any key not in this set is silently rejected to prevent DB pollution.
const ALLOWED_SETTING_KEYS = new Set([
  "site_title", "site_tagline", "site_description",
  "contact_email", "contact_phone", "contact_address",
  "showreel_url", "showreel_poster",
  "social_instagram", "social_linkedin", "social_vimeo", "social_youtube",
  "footer_text", "footer_tagline",
  "seo_title", "seo_description", "seo_og_image",
  "notification_email",
  "logo_url",
  "why_video_url", "before_video_url", "after_video_url",
  "hero_video_url", "hero_video_poster",
  "awards_text", "about_headline", "about_body", "address",
]);

router.put("/settings/:key", requireAuth, async (req, res) => {
  const key = String(req.params.key);
  if (!ALLOWED_SETTING_KEYS.has(key)) {
    res.status(400).json({ error: `Setting key "${key}" is not allowed.` });
    return;
  }
  const parsed = settingUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Value is required" });
    return;
  }
  const label = parsed.data.label ?? key.replace(/_/g, " ").replace(/\b\w/g, (c: string) => c.toUpperCase());
  await db
    .insert(siteSettingsTable)
    .values({ key, value: parsed.data.value, label })
    .onConflictDoUpdate({ target: siteSettingsTable.key, set: { value: parsed.data.value, updated_at: new Date() } });
  res.json({ key, value: parsed.data.value });
});

router.get("/services", requireAuth, async (_req, res) => {
  const services = await db.select().from(servicesTable).orderBy(servicesTable.display_order);
  res.json(services);
});

const serviceUpdateSchema = z.object({
  title: z.string().min(1).optional(),
  description: z.string().optional(),
  video_url: z.string().optional().nullable(),
  poster_url: z.string().optional().nullable(),
  carousel_tag: z.string().optional().nullable(),
});

router.put("/services/:id", requireAuth, async (req, res) => {
  const id = parseInt(String(req.params.id), 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid service ID" }); return; }
  const parsed = serviceUpdateSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Validation failed", details: parsed.error.flatten() }); return; }
  const [service] = await db.update(servicesTable).set({ ...parsed.data, updated_at: new Date() }).where(eq(servicesTable.id, id)).returning();
  if (!service) { res.status(404).json({ error: "Service not found" }); return; }
  res.json(service);
});

router.get("/projects", requireAuth, async (_req, res) => {
  const projects = await db.select().from(projectsTable).orderBy(desc(projectsTable.created_at));
  res.json(projects);
});

const projectFeaturedSchema = z.object({ is_featured: z.boolean() });

router.patch("/projects/:id/featured", requireAuth, async (req, res) => {
  const id = parseInt(String(req.params.id), 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid project ID" }); return; }
  const parsed = projectFeaturedSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "is_featured (boolean) required" }); return; }
  const [project] = await db.update(projectsTable).set({ is_featured: parsed.data.is_featured }).where(eq(projectsTable.id, id)).returning();
  if (!project) { res.status(404).json({ error: "Project not found" }); return; }
  res.json(project);
});

const projectWriteSchema = z.object({
  slug: z.string().min(1, "Slug is required").regex(/^[a-z0-9_-]+$/, "Slug must be lowercase letters, numbers, hyphens, and underscores only"),
  title: z.string().min(1, "Title is required"),
  category: z.enum(["film_tv", "advertising", "ai", "unreal", "web_series"]),
  client: z.string(),
  client_logo: z.string().nullable().optional(),
  client_display_mode: z.enum(["logo", "text"]).default("text"),
  client_display_text: z.string().nullable().optional(),
  year: z.coerce.number().int().min(1900).max(2100),
  highlights: z.string().min(1, "Highlights is required"),
  vfx_supervisor: z.string().default(""),
  vfx_producer: z.string().optional().nullable(),
  video_url: z.string().min(1, "Video URL is required").url("Must be a valid URL"),
  poster_url: z.string().url("Must be a valid URL").nullable().optional(),
  video_aspect_ratio: z.string().nullable().optional(),
  is_featured: z.boolean().default(false),
});

router.post("/projects", requireAuth, async (req, res) => {
  const parsed = projectWriteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Validation failed", details: parsed.error.flatten() });
    return;
  }
  const data = { ...parsed.data };
  if (data.client_display_text?.trim()) data.client = "";
  try {
    const [project] = await db.insert(projectsTable).values(data).returning();
    res.status(201).json(project);
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === "23505") {
      res.status(409).json({ error: "A project with this slug already exists" });
    } else {
      res.status(500).json({ error: "Failed to create project" });
    }
  }
});

router.put("/projects/:id", requireAuth, async (req, res) => {
  const id = parseInt(String(req.params.id), 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid project ID" }); return; }
  const parsed = projectWriteSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Validation failed", details: parsed.error.flatten() });
    return;
  }
  const data = { ...parsed.data };
  if (data.client_display_text?.trim()) data.client = "";
  try {
    const [project] = await db.update(projectsTable).set({ ...data, updated_at: new Date() }).where(eq(projectsTable.id, id)).returning();
    if (!project) { res.status(404).json({ error: "Project not found" }); return; }
    res.json(project);
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === "23505") {
      res.status(409).json({ error: "A project with this slug already exists" });
    } else {
      res.status(500).json({ error: "Failed to update project" });
    }
  }
});

router.delete("/projects/:id", requireAuth, async (req, res) => {
  const id = parseInt(String(req.params.id), 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid project ID" }); return; }
  const [project] = await db.delete(projectsTable).where(eq(projectsTable.id, id)).returning();
  if (!project) { res.status(404).json({ error: "Project not found" }); return; }
  await logAudit("project_deleted", { project_id: id, title: project.title, client: project.client, year: project.year }, req);
  res.status(204).end();
});

const notifEmailSchema = z.object({
  email: z.string().email("Valid email required"),
  label: z.string().max(100).default(""),
  is_active: z.boolean().default(true),
});

router.get("/notification-emails", requireAuth, async (_req, res) => {
  const rows = await db.select().from(notificationEmailsTable).orderBy(notificationEmailsTable.created_at);
  res.json(rows);
});

router.post("/notification-emails", requireAuth, async (req, res) => {
  const parsed = notifEmailSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Validation failed", details: parsed.error.flatten() });
    return;
  }
  try {
    const [row] = await db.insert(notificationEmailsTable).values(parsed.data).returning();
    res.status(201).json(row);
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === "23505") {
      res.status(409).json({ error: "This email address is already in the list." });
    } else {
      res.status(500).json({ error: "Failed to add email" });
    }
  }
});

router.patch("/notification-emails/:id", requireAuth, async (req, res) => {
  const id = parseInt(String(req.params.id), 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  const parsed = notifEmailSchema.partial().safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Validation failed", details: parsed.error.flatten() }); return; }
  const [row] = await db.update(notificationEmailsTable).set(parsed.data).where(eq(notificationEmailsTable.id, id)).returning();
  if (!row) { res.status(404).json({ error: "Not found" }); return; }
  res.json(row);
});

router.delete("/notification-emails/:id", requireAuth, async (req, res) => {
  const id = parseInt(String(req.params.id), 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  const [deleted] = await db.delete(notificationEmailsTable).where(eq(notificationEmailsTable.id, id)).returning();
  if (!deleted) { res.status(404).json({ error: "Not found" }); return; }
  res.status(204).end();
});

const auditQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  action: z.string().max(100).optional(),
});

router.get("/audit-logs", requireAuth, async (req, res) => {
  const parsed = auditQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid query parameters" });
    return;
  }
  const { page, limit, action } = parsed.data;
  const offset = (page - 1) * limit;

  const whereClause = action ? eq(auditLogsTable.action, action) : undefined;

  const [data, totalResult] = await Promise.all([
    whereClause
      ? db.select().from(auditLogsTable).where(whereClause).orderBy(desc(auditLogsTable.created_at)).limit(limit).offset(offset)
      : db.select().from(auditLogsTable).orderBy(desc(auditLogsTable.created_at)).limit(limit).offset(offset),
    whereClause
      ? db.select({ count: count() }).from(auditLogsTable).where(whereClause)
      : db.select({ count: count() }).from(auditLogsTable),
  ]);

  res.json({
    data,
    total: totalResult[0]?.count ?? 0,
    page,
    limit,
    totalPages: Math.ceil((totalResult[0]?.count ?? 0) / limit),
  });
});

router.get("/analytics", requireAuth, async (_req, res) => {
  const now = new Date();
  const thirtyDaysAgo = new Date(now); thirtyDaysAgo.setDate(now.getDate() - 30);
  const eightWeeksAgo = new Date(now); eightWeeksAgo.setDate(now.getDate() - 56);

  const [
    totalMessages,
    unreadMessages,
    totalProjects,
    totalApplications,
    messagesByDay,
    projectsByCategory,
    applicationsByWeek,
  ] = await Promise.all([
    db.select({ count: count() }).from(contactMessagesTable),
    db.select({ count: count() }).from(contactMessagesTable).where(eq(contactMessagesTable.is_read, false)),
    db.select({ count: count() }).from(projectsTable),
    db.select({ count: count() }).from(jobApplicationsTable),
    db.select({
      date: sql<string>`(date_trunc('day', ${contactMessagesTable.created_at}) AT TIME ZONE 'UTC')::date::text`,
      count: count(),
    }).from(contactMessagesTable)
      .where(gte(contactMessagesTable.created_at, thirtyDaysAgo))
      .groupBy(sql`date_trunc('day', ${contactMessagesTable.created_at})`)
      .orderBy(sql`date_trunc('day', ${contactMessagesTable.created_at})`),
    db.select({
      category: projectsTable.category,
      count: count(),
    }).from(projectsTable)
      .groupBy(projectsTable.category)
      .orderBy(desc(count())),
    db.select({
      week: sql<string>`(date_trunc('week', ${jobApplicationsTable.created_at}) AT TIME ZONE 'UTC')::date::text`,
      count: count(),
    }).from(jobApplicationsTable)
      .where(gte(jobApplicationsTable.created_at, eightWeeksAgo))
      .groupBy(sql`date_trunc('week', ${jobApplicationsTable.created_at})`)
      .orderBy(sql`date_trunc('week', ${jobApplicationsTable.created_at})`),
  ]);

  res.json({
    summary: {
      total_messages: totalMessages[0]?.count ?? 0,
      unread_messages: unreadMessages[0]?.count ?? 0,
      total_projects: totalProjects[0]?.count ?? 0,
      total_applications: totalApplications[0]?.count ?? 0,
    },
    messages_by_day: messagesByDay,
    projects_by_category: projectsByCategory,
    applications_by_week: applicationsByWeek,
  });
});

export default router;
