/**
 * The only module that touches `@sentry/react` directly.
 *
 * NAMED imports matter here: `import("@sentry/react")` as a namespace would
 * defeat tree-shaking and pull Replay, Feedback, Canvas etc. (~1.5 MB of
 * source) into the chunk. Importing exactly what we use keeps the deferred
 * Sentry chunk the same size it was when it lived in the main bundle.
 */
import { init, browserTracingIntegration, captureException } from "@sentry/react";

export { init, browserTracingIntegration, captureException };
