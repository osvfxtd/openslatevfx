import { Router, type IRouter } from "express";
import { HealthCheckResponse } from "@workspace/api-zod";
import { sendContactAlert } from "../lib/mailer.js";

const router: IRouter = Router();

router.get("/healthz", (_req, res) => {
  const data = HealthCheckResponse.parse({ status: "ok" });
  res.json(data);
});

router.get("/health", (_req, res) => {
  const data = HealthCheckResponse.parse({ status: "ok" });
  res.json(data);
});

router.get("/health/email-test", async (_req, res) => {
  try {
    await sendContactAlert({
      name: "Email Test",
      email: "test@example.com",
      mobile: "+91 9999999999",
      company: "Test",
      project_type: "film_tv",
      message: "This is a test email from the health check endpoint.",
    });
    res.json({ status: "ok", message: "Email sent successfully — check your inbox." });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({ status: "error", message });
  }
});

export default router;
