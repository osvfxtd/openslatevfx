import { Router, type IRouter } from "express";
import multer from "multer";
import { db, jobOpeningsTable, jobApplicationsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { z } from "zod";
import rateLimit from "express-rate-limit";
import { sendApplicationAlert } from "../lib/mailer.js";

const router: IRouter = Router();

const applyLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many applications from this IP. Please try again later." },
  skipSuccessfulRequests: false,
});

const ALLOWED_RESUME_MIMETYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_RESUME_MIMETYPES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Only PDF, DOC, or DOCX files are allowed"));
    }
  },
});

router.get("/", async (_req, res) => {
  try {
    const jobs = await db.select().from(jobOpeningsTable)
      .where(eq(jobOpeningsTable.is_active, true))
      .orderBy(jobOpeningsTable.created_at);
    res.json(jobs);
  } catch (err) {
    console.error("[careers] DB select failed:", (err as Error)?.message ?? err);
    res.status(500).json({ error: "Failed to fetch job listings. Please try again." });
  }
});

const applySchema = z.object({
  name: z.string().min(1, "Name is required").max(200),
  email: z.string().email("Valid email is required").max(254),
  phone: z.string().regex(/^\+\d{1,4}[\d\s\-]{4,15}$/, "Valid phone number with country code required").max(25),
  showreel_link: z.string().url().optional().or(z.literal("")),
  notice_period: z.string().max(100).optional(),
});

router.post("/:id/apply", applyLimiter, (req, res, next) => {
  upload.single("resume")(req, res, (err) => {
    if (err) {
      if (err.code === "LIMIT_FILE_SIZE") {
        res.status(400).json({ error: "Resume file is too large. Maximum size is 10 MB." });
        return;
      }
      res.status(400).json({ error: err.message ?? "Invalid file upload." });
      return;
    }
    next();
  });
}, async (req, res) => {
  const jobId = parseInt(String(req.params.id), 10);
  if (isNaN(jobId)) {
    res.status(400).json({ error: "Invalid job ID" });
    return;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let job: any;
  try {
    [job] = await db.select().from(jobOpeningsTable).where(eq(jobOpeningsTable.id, jobId));
  } catch (err) {
    console.error("[careers] DB select job failed:", (err as Error)?.message ?? err);
    res.status(500).json({ error: "Failed to look up job opening. Please try again." });
    return;
  }
  if (!job || !job.is_active) {
    res.status(404).json({ error: "Job opening not found or no longer active" });
    return;
  }

  const parsed = applySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Validation failed", details: parsed.error.flatten() });
    return;
  }

  const { name, email, phone, showreel_link, notice_period } = parsed.data;

  let resume_filename: string | undefined;
  let resume_data: string | undefined;
  let resume_mimetype: string | undefined;

  if (req.file) {
    // Magic-bytes validation — ignore client-declared MIME type (trivially forged)
    // and inspect the actual binary signature of the uploaded buffer instead.
    const { fileTypeFromBuffer } = await import("file-type");
    const detected = await fileTypeFromBuffer(req.file.buffer);

    // Allowed signatures:
    //   pdf  → application/pdf
    //   docx → application/vnd.openxmlformats-officedocument.wordprocessingml.document
    //   cfb  → application/x-cfb (Compound File Binary — covers legacy .doc, .xls, etc.)
    //          We narrow cfb further by checking the declared filename extension.
    const allowedByMagic =
      detected?.ext === "pdf" ||
      detected?.ext === "docx" ||
      (detected?.ext === "cfb" && /\.(doc)$/i.test(req.file.originalname));

    if (!allowedByMagic) {
      res.status(400).json({ error: "Only PDF, DOC, or DOCX files are allowed" });
      return;
    }

    resume_filename = req.file.originalname.replace(/[^a-zA-Z0-9._\-]/g, "_").slice(0, 200);
    resume_data = req.file.buffer.toString("base64");
    // Use the detected MIME type, not the client-supplied one
    resume_mimetype = detected?.mime ?? "application/octet-stream";
  }

  let application: { id: number } | undefined;
  try {
    [application] = await db.insert(jobApplicationsTable).values({
      job_id: jobId,
      name,
      email,
      phone,
      showreel_link: showreel_link || null,
      resume_filename: resume_filename ?? null,
      resume_data: resume_data ?? null,
      resume_mimetype: resume_mimetype ?? null,
      notice_period: notice_period || null,
    }).returning();
  } catch (err) {
    console.error("[careers] DB insert application failed:", (err as Error)?.message ?? err);
    res.status(500).json({ error: "Failed to submit application. Please try again." });
    return;
  }

  sendApplicationAlert({
    name,
    email,
    phone,
    job_title: job.title,
    job_department: job.department,
    showreel_link: showreel_link || null,
    notice_period: notice_period || null,
    resume_filename: resume_filename ?? null,
  }).catch((err) => {
    console.error("[mailer] Failed to send application alert:", err?.message ?? err);
  });

  res.status(201).json({ id: application?.id, message: "Application submitted successfully" });
});

export default router;
