import { Router, type IRouter } from "express";
import { db, contactMessagesTable } from "@workspace/db";
import { z } from "zod";
import rateLimit from "express-rate-limit";
import { sendContactAlert } from "../lib/mailer.js";

const router: IRouter = Router();

const contactLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many submissions from this IP. Please try again later." },
  skipSuccessfulRequests: false,
});

const contactSchema = z.object({
  name: z.string().min(1, "Name is required").max(200),
  email: z.string().email("Valid email is required").max(254),
  mobile: z.string().regex(/^\+\d{1,4}[\d\s\-]{4,15}$/, "Valid phone number with country code required").max(25),
  company: z.string().max(200).optional(),
  project_type: z.enum(["film_tv", "advertising", "ai", "unreal", "web_series"]).optional(),
  message: z.string().min(10, "Message must be at least 10 characters").max(5000),
  _trap: z.string().optional(),
});

router.post("/", contactLimiter, async (req, res) => {
  const parsed = contactSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Validation failed", details: parsed.error.flatten() });
    return;
  }

  if (parsed.data._trap) {
    res.status(201).json({ id: 0 });
    return;
  }

  const { _trap: _ignored, ...safeData } = parsed.data;

  let message: { id: number } | undefined;
  try {
    [message] = await db.insert(contactMessagesTable).values(safeData).returning();
  } catch (err) {
    console.error("[contact] DB insert failed:", (err as Error)?.message ?? err);
    res.status(500).json({ error: "Failed to save message. Please try again." });
    return;
  }

  sendContactAlert(safeData).catch((err) => {
    console.error("[mailer] Failed to send contact alert:", err?.message ?? err);
  });

  res.status(201).json(message);
});

export default router;
