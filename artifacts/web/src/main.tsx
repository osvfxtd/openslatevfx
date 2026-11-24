import { createRoot } from "react-dom/client";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import App from "./App";
import { initSentry } from "./lib/sentry";
import "./index.css";

// Sentry is loaded as a deferred chunk after first paint (see src/lib/sentry.ts).
// Same configuration as before; errors raised before it is ready are buffered
// and replayed, so nothing is lost — but ~75 kB gz leaves the critical path.
initSentry();

createRoot(document.getElementById("root")!).render(
  <>
    <App />
    <Analytics />
    <SpeedInsights />
  </>
);
// NOTE: do NOT lift body.style.visibility here.
// root.render() is async in React 18 — it schedules work but does not
// commit the DOM synchronously. The visibility guard is lifted inside App
// via a double-rAF in useLayoutEffect, which fires after React commits the
// DOM and after the GPU compositor layers have been initialized.
