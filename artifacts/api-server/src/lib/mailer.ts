import nodemailer from "nodemailer";
import { db, notificationEmailsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

export interface ContactEmailData {
  name: string;
  email: string;
  mobile: string;
  company?: string;
  project_type?: string;
  message: string;
}

export interface ApplicationEmailData {
  name: string;
  email: string;
  phone: string;
  job_title: string;
  job_department: string;
  showreel_link?: string | null;
  notice_period?: string | null;
  resume_filename?: string | null;
}

function createTransport() {
  const user = process.env.GMAIL_USER;
  const clientId = process.env.GMAIL_CLIENT_ID;
  const clientSecret = process.env.GMAIL_CLIENT_SECRET;
  const refreshToken = process.env.GMAIL_REFRESH_TOKEN;

  if (!user) throw new Error("GMAIL_USER is required");

  // Prefer OAuth2 (works from cloud IPs; not blocked like app passwords)
  if (clientId && clientSecret && refreshToken) {
    return nodemailer.createTransport({
      service: "gmail",
      auth: {
        type: "OAuth2",
        user,
        clientId,
        clientSecret,
        refreshToken,
      },
    });
  }

  // Fallback: app password SMTP (may be blocked on some cloud IPs)
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!pass) throw new Error("Either GMAIL_CLIENT_ID/SECRET/REFRESH_TOKEN (OAuth2) or GMAIL_APP_PASSWORD is required");

  console.warn("[mailer] Using app-password SMTP — prefer OAuth2 for reliable cloud delivery.");
  return nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 587,
    secure: false,
    requireTLS: true,
    family: 4,
    auth: { user, pass },
  });
}

function getEnvFallbackRecipients(): string[] {
  const raw = process.env.SMTP_TO ?? "";
  const emails = raw.split(",").map((e) => e.trim()).filter(Boolean);
  return emails.length > 0 ? emails : [];
}

async function getActiveRecipients(): Promise<string[]> {
  try {
    const rows = await db
      .select()
      .from(notificationEmailsTable)
      .where(eq(notificationEmailsTable.is_active, true));
    const emails = rows.map((r) => r.email).filter(Boolean);
    if (emails.length > 0) return emails;
  } catch (err) {
    console.warn("[mailer] Could not query notification_emails table:", err);
  }
  const fallback = getEnvFallbackRecipients();
  if (fallback.length > 0) return fallback;
  return ["osjobs@openslatevfx.com"];
}

export async function sendContactAlert(data: ContactEmailData): Promise<void> {
  if (!process.env.GMAIL_USER) {
    console.warn("[mailer] GMAIL_USER not set — skipping email.");
    return;
  }

  const recipients = await getActiveRecipients();

  const projectTypeLabel: Record<string, string> = {
    film_tv: "Film & TV",
    web_series: "Web Series",
    advertising: "Advertising & Brand",
    unreal: "Unreal Previz & Post Viz",
    ai: "Generative AI",
  };

  const projectType = data.project_type
    ? projectTypeLabel[data.project_type] ?? data.project_type
    : "Not specified";

  // nosemgrep: javascript.lang.security.html-in-template-string
  // All user-supplied values are passed through escHtml() before interpolation.
  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    body { margin: 0; padding: 0; background: #0a0a0a; font-family: 'Segoe UI', Arial, sans-serif; }
    .wrap { max-width: 560px; margin: 32px auto; background: #111; border: 1px solid #222; border-radius: 12px; overflow: hidden; }
    .header { background: #000; padding: 28px 32px; border-bottom: 1px solid #1e1e1e; }
    .header h1 { margin: 0; font-size: 20px; font-weight: 600; color: #fff; letter-spacing: 0.04em; }
    .header p  { margin: 4px 0 0; font-size: 12px; color: #555; letter-spacing: 0.08em; text-transform: uppercase; }
    .badge { display: inline-block; background: #0f2e1a; color: #4ade80; font-size: 11px; font-weight: 600;
             letter-spacing: 0.12em; text-transform: uppercase; padding: 4px 12px; border-radius: 99px;
             border: 1px solid #1a4a2a; margin-top: 10px; }
    .body { padding: 28px 32px; }
    .row { margin-bottom: 18px; }
    .label { font-size: 10px; font-weight: 600; letter-spacing: 0.18em; text-transform: uppercase; color: #4ade80; margin-bottom: 4px; }
    .value { font-size: 15px; color: #e5e5e5; line-height: 1.5; word-break: break-word; }
    .message-box { background: #0d0d0d; border: 1px solid #1e1e1e; border-radius: 8px; padding: 16px; margin-top: 4px; }
    .divider { border: none; border-top: 1px solid #1e1e1e; margin: 22px 0; }
    .footer { padding: 16px 32px; background: #0a0a0a; border-top: 1px solid #1a1a1a; font-size: 11px; color: #444; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="header">
      <h1>Open Slate VFX</h1>
      <p>New Contact Form Submission</p>
      <span class="badge">New Lead</span>
    </div>
    <div class="body">
      <div class="row"><div class="label">Name</div><div class="value">${escHtml(data.name)}</div></div>
      <div class="row"><div class="label">Email</div><div class="value"><a href="mailto:${escHtml(data.email)}" style="color:#4ade80;text-decoration:none;">${escHtml(data.email)}</a></div></div>
      <div class="row"><div class="label">Mobile</div><div class="value">${escHtml(data.mobile)}</div></div>
      <div class="row"><div class="label">Company</div><div class="value">${escHtml(data.company ?? "—")}</div></div>
      <div class="row"><div class="label">Project Type</div><div class="value">${escHtml(projectType)}</div></div>
      <hr class="divider" />
      <div class="row"><div class="label">Message</div><div class="message-box value">${escHtml(data.message).replace(/\n/g, "<br/>")}</div></div>
    </div>
    <div class="footer">Sent via openslatevfx.com contact form · ${new Date().toUTCString()}</div>
  </div>
</body>
</html>`;

  const transport = createTransport();
  await transport.sendMail({
    from: `"Open Slate VFX" <${process.env.GMAIL_USER}>`,
    to: recipients.join(", "),
    replyTo: data.email,
    subject: `[New Inquiry] ${data.name} — ${projectType}`,
    html,
  });

  console.log(`[mailer] Contact alert sent to [${recipients.join(", ")}] for "${data.name}"`);
}

export async function sendApplicationAlert(data: ApplicationEmailData): Promise<void> {
  if (!process.env.GMAIL_USER) {
    console.warn("[mailer] GMAIL_USER not set — skipping application email.");
    return;
  }

  const recipients = await getActiveRecipients();

  // nosemgrep: javascript.lang.security.html-in-template-string
  // All user-supplied values are passed through escHtml() before interpolation.
  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    body { margin: 0; padding: 0; background: #0a0a0a; font-family: 'Segoe UI', Arial, sans-serif; }
    .wrap { max-width: 560px; margin: 32px auto; background: #111; border: 1px solid #222; border-radius: 12px; overflow: hidden; }
    .header { background: #000; padding: 28px 32px; border-bottom: 1px solid #1e1e1e; }
    .header h1 { margin: 0; font-size: 20px; font-weight: 600; color: #fff; letter-spacing: 0.04em; }
    .header p  { margin: 4px 0 0; font-size: 12px; color: #555; letter-spacing: 0.08em; text-transform: uppercase; }
    .badge { display: inline-block; font-size: 11px; font-weight: 600; letter-spacing: 0.12em; text-transform: uppercase;
             padding: 4px 12px; border-radius: 99px; margin-top: 10px; background: #1a1f3a; color: #818cf8; border: 1px solid #2a3060; }
    .body { padding: 28px 32px; }
    .row { margin-bottom: 18px; }
    .label { font-size: 10px; font-weight: 600; letter-spacing: 0.18em; text-transform: uppercase; color: #818cf8; margin-bottom: 4px; }
    .value { font-size: 15px; color: #e5e5e5; line-height: 1.5; word-break: break-word; }
    .job-box { background: #0d0d16; border: 1px solid #2a3060; border-radius: 8px; padding: 16px; margin-bottom: 22px; }
    .job-title { font-size: 17px; font-weight: 700; color: #fff; margin-bottom: 4px; }
    .job-dept { font-size: 12px; color: #818cf8; letter-spacing: 0.06em; text-transform: uppercase; }
    .pill { display: inline-block; font-size: 11px; background: #1a1f3a; color: #818cf8; padding: 3px 10px; border-radius: 99px; border: 1px solid #2a3060; margin-right: 6px; }
    .link-btn { display: inline-block; margin-top: 6px; padding: 6px 14px; background: #818cf8; color: #000; font-size: 12px; font-weight: 700; text-decoration: none; border-radius: 6px; }
    .divider { border: none; border-top: 1px solid #1e1e1e; margin: 22px 0; }
    .footer { padding: 16px 32px; background: #0a0a0a; border-top: 1px solid #1a1a1a; font-size: 11px; color: #444; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="header">
      <h1>Open Slate VFX</h1>
      <p>New Job Application</p>
      <span class="badge">New Applicant</span>
    </div>
    <div class="body">
      <div class="job-box">
        <div class="job-title">${escHtml(data.job_title)}</div>
        <div class="job-dept">${escHtml(data.job_department)}</div>
      </div>

      <div class="row"><div class="label">Applicant Name</div><div class="value">${escHtml(data.name)}</div></div>
      <div class="row"><div class="label">Email</div><div class="value"><a href="mailto:${escHtml(data.email)}" style="color:#818cf8;text-decoration:none;">${escHtml(data.email)}</a></div></div>
      <div class="row"><div class="label">Phone</div><div class="value">${escHtml(data.phone)}</div></div>

      <hr class="divider" />

      <div class="row">
        <div class="label">Notice Period</div>
        <div class="value">${escHtml(data.notice_period ?? "Not specified")}</div>
      </div>

      <div class="row">
        <div class="label">Resume</div>
        <div class="value">
          ${data.resume_filename
            ? `<span class="pill">&#128206; ${escHtml(data.resume_filename)}</span><br/><span style="font-size:12px;color:#666;">Download from the admin panel &rarr; Applications tab</span>`
            : `<span style="color:#666;font-style:italic;">No resume attached</span>`
          }
        </div>
      </div>

      ${data.showreel_link ? `
      <div class="row">
        <div class="label">Showreel</div>
        <div class="value"><a href="${escHtml(data.showreel_link)}" class="link-btn" target="_blank">View Showreel &rarr;</a></div>
      </div>` : ""}
    </div>
    <div class="footer">Submitted via openslatevfx.com careers page · ${new Date().toUTCString()}</div>
  </div>
</body>
</html>`;

  const transport = createTransport();
  await transport.sendMail({
    from: `"Open Slate VFX" <${process.env.GMAIL_USER}>`,
    to: recipients.join(", "),
    replyTo: data.email,
    subject: `[New Application] ${data.name} — ${data.job_title}`,
    html,
  });

  console.log(`[mailer] Application alert sent to [${recipients.join(", ")}] for "${data.name}" → ${data.job_title}`);
}

function escHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
