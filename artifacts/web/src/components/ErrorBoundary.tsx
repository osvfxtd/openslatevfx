import { Component, type ReactNode, type ErrorInfo } from "react";
import { captureException } from "@/lib/sentry";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  eventId: string | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null, eventId: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, eventId: null };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("ErrorBoundary caught:", error, info.componentStack);

    // Capture to Sentry with full React component stack context.
    // This fires in production (Sentry is disabled in dev via src/lib/sentry.ts).
    // The eventId lets us surface a "Report Feedback" dialog if desired.
    // Sentry is loaded lazily, so the id resolves asynchronously; the fallback
    // UI shows it as soon as it is available.
    void captureException(error, {
      contexts: {
        react: {
          componentStack: info.componentStack ?? "(unavailable)",
        },
      },
      tags: {
        source: "error-boundary",
      },
    }).then((eventId) => {
      if (eventId) this.setState({ eventId });
    });
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback !== undefined) return this.props.fallback;
      return (
        <div
          style={{
            minHeight: "100vh",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            background: "#040404",
            color: "#fff",
            fontFamily: "sans-serif",
            padding: "2rem",
            textAlign: "center",
          }}
        >
          <h1 style={{ fontSize: "2rem", marginBottom: "1rem", letterSpacing: "0.2em" }}>
            SOMETHING WENT WRONG
          </h1>
          <p style={{ color: "rgba(255,255,255,0.5)", marginBottom: "2rem", maxWidth: 480 }}>
            An unexpected error occurred. Please refresh the page to continue.
          </p>
          {this.state.eventId && (
            <p style={{ color: "rgba(255,255,255,0.25)", fontSize: "0.7rem", marginBottom: "1.5rem", fontFamily: "monospace" }}>
              Ref: {this.state.eventId}
            </p>
          )}
          <button
            onClick={() => window.location.reload()}
            style={{
              padding: "0.75rem 2rem",
              border: "1px solid rgba(255,255,255,0.2)",
              background: "transparent",
              color: "#fff",
              cursor: "pointer",
              letterSpacing: "0.15em",
              fontSize: "0.85rem",
            }}
          >
            REFRESH PAGE
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
