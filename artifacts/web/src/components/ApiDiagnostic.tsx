import { useEffect, useState } from "react";

interface Check {
  label: string;
  status: "pending" | "ok" | "fail" | "warn";
  detail: string;
}

const API_URL = ((import.meta.env.VITE_API_URL as string | undefined) ?? "").replace(/\/$/, "");

export function ApiDiagnostic() {
  const [checks, setChecks] = useState<Check[]>([
    { label: "VITE_API_URL configured", status: "pending", detail: "" },
    { label: "API reachable (/api/healthz)", status: "pending", detail: "" },
    { label: "CORS headers present", status: "pending", detail: "" },
    { label: "Projects endpoint", status: "pending", detail: "" },
    { label: "Services endpoint", status: "pending", detail: "" },
    { label: "Careers endpoint", status: "pending", detail: "" },
  ]);

  function update(index: number, patch: Partial<Check>) {
    setChecks(prev => prev.map((c, i) => i === index ? { ...c, ...patch } : c));
  }

  useEffect(() => {
    // Check 0: VITE_API_URL
    if (API_URL) {
      update(0, { status: "ok", detail: API_URL });
    } else {
      update(0, {
        status: "fail",
        detail: 'Not set — all API calls go to Vercel (which has no backend). Add VITE_API_URL=https://your-railway-url.railway.app in Vercel → Settings → Environment Variables, then redeploy.',
      });
    }

    const base = API_URL || window.location.origin;

    // Check 1 + 2: health + CORS
    (async () => {
      try {
        const res = await fetch(`${base}/api/healthz`, { method: "GET" });
        const corsHeader = res.headers.get("access-control-allow-origin");
        if (res.ok) {
          const body = await res.json().catch(() => ({}));
          update(1, { status: "ok", detail: `HTTP ${res.status} — ${JSON.stringify(body)}` });
        } else {
          update(1, { status: "fail", detail: `HTTP ${res.status}` });
        }
        if (corsHeader) {
          update(2, { status: "ok", detail: `access-control-allow-origin: ${corsHeader}` });
        } else {
          update(2, {
            status: "warn",
            detail: `No CORS header returned. Add ALLOWED_ORIGINS=https://openslatevfx.com,https://www.openslatevfx.com in Railway env vars.`,
          });
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        update(1, { status: "fail", detail: `Network error: ${msg} — Railway may be down, wrong URL, or CORS is blocking the request.` });
        update(2, { status: "fail", detail: "Could not reach API — CORS check skipped." });
      }
    })();

    // Check 3: Projects
    (async () => {
      try {
        const res = await fetch(`${base}/api/projects?limit=1`);
        if (res.ok) {
          const body = await res.json();
          const count = body?.total ?? (Array.isArray(body) ? body.length : "?");
          update(3, { status: "ok", detail: `HTTP ${res.status} — ${count} total projects in DB` });
        } else {
          update(3, { status: "fail", detail: `HTTP ${res.status}` });
        }
      } catch (err: unknown) {
        update(3, { status: "fail", detail: err instanceof Error ? err.message : String(err) });
      }
    })();

    // Check 4: Services
    (async () => {
      try {
        const res = await fetch(`${base}/api/services`);
        if (res.ok) {
          const body = await res.json();
          const count = Array.isArray(body) ? body.length : "?";
          update(4, { status: "ok", detail: `HTTP ${res.status} — ${count} services in DB` });
        } else {
          update(4, { status: "fail", detail: `HTTP ${res.status}` });
        }
      } catch (err: unknown) {
        update(4, { status: "fail", detail: err instanceof Error ? err.message : String(err) });
      }
    })();

    // Check 5: Careers
    (async () => {
      try {
        const res = await fetch(`${base}/api/careers`);
        if (res.ok) {
          const body = await res.json();
          const count = Array.isArray(body) ? body.length : "?";
          update(5, { status: "ok", detail: `HTTP ${res.status} — ${count} active job openings` });
        } else {
          update(5, { status: "fail", detail: `HTTP ${res.status}` });
        }
      } catch (err: unknown) {
        update(5, { status: "fail", detail: err instanceof Error ? err.message : String(err) });
      }
    })();
  }, []);

  const icon = (s: Check["status"]) =>
    s === "ok" ? "✅" : s === "fail" ? "❌" : s === "warn" ? "⚠️" : "⏳";

  return (
    <div style={{
      position: "fixed", inset: 0, zIndex: 99999,
      background: "#03050e", color: "#e2e8f0",
      fontFamily: "monospace", fontSize: "13px",
      padding: "32px", overflowY: "auto",
    }}>
      <div style={{ maxWidth: 760, margin: "0 auto" }}>
        <div style={{ marginBottom: 24 }}>
          <h1 style={{ fontSize: 20, fontWeight: 700, color: "#93c5fd", marginBottom: 4 }}>
            Openslate VFX — Production Diagnostic
          </h1>
          <p style={{ color: "#64748b", fontSize: 12 }}>
            Visit <strong style={{ color: "#e2e8f0" }}>openslatevfx.com?debug=1</strong> to run this check anytime.
            Remove <code>?debug=1</code> to return to the site.
          </p>
        </div>

        <div style={{ marginBottom: 16 }}>
          <div style={{ color: "#64748b", fontSize: 11, marginBottom: 8 }}>CONFIGURED API URL (baked at build time)</div>
          <div style={{
            background: "#0f172a", border: "1px solid #1e293b",
            borderRadius: 6, padding: "10px 14px",
            color: API_URL ? "#86efac" : "#f87171",
            wordBreak: "break-all",
          }}>
            {API_URL || '(empty string — VITE_API_URL not set in Vercel)'}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {checks.map((c, i) => (
            <div key={i} style={{
              background: "#0f172a", border: "1px solid #1e293b",
              borderRadius: 8, padding: "12px 16px",
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: c.detail ? 6 : 0 }}>
                <span style={{ fontSize: 16 }}>{icon(c.status)}</span>
                <span style={{ fontWeight: 600, color: "#e2e8f0" }}>{c.label}</span>
              </div>
              {c.detail && (
                <div style={{
                  marginLeft: 26, color: "#94a3b8", fontSize: 12,
                  lineHeight: 1.6, wordBreak: "break-word",
                }}>
                  {c.detail}
                </div>
              )}
            </div>
          ))}
        </div>

        <div style={{ marginTop: 24, background: "#0f172a", border: "1px solid #1e293b", borderRadius: 8, padding: "16px" }}>
          <div style={{ color: "#64748b", fontSize: 11, marginBottom: 10 }}>QUICK FIXES BY SYMPTOM</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, color: "#94a3b8", fontSize: 12, lineHeight: 1.8 }}>
            <div><span style={{ color: "#f87171" }}>VITE_API_URL empty →</span> Vercel → Settings → Environment Variables → add VITE_API_URL=https://yourapp.railway.app → Redeploy</div>
            <div><span style={{ color: "#f87171" }}>Network error / CORS →</span> Railway → Variables → add ALLOWED_ORIGINS=https://openslatevfx.com,https://www.openslatevfx.com</div>
            <div><span style={{ color: "#f87171" }}>0 projects in DB →</span> Railway → Deployments → Redeploy (auto-seed runs on boot)</div>
            <div><span style={{ color: "#f87171" }}>API returns 500 →</span> Railway → Logs → look for "Seed failed" or "DATABASE_URL" errors</div>
          </div>
        </div>

        <div style={{ marginTop: 16, textAlign: "center" }}>
          <a href="/" style={{ color: "#60a5fa", fontSize: 12, textDecoration: "none" }}>
            ← Back to site
          </a>
        </div>
      </div>
    </div>
  );
}
