import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import * as Sentry from "@sentry/react";
import { DemoApp, LiveApp } from "./App";
import "./styles.css";

// Error monitoring (BUILD BREAK partner). DSN comes from the deploy env;
// without it the app runs exactly as before.
const sentryDsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;
if (sentryDsn) {
  Sentry.init({ dsn: sentryDsn, tracesSampleRate: 0.1 });
}

const convexUrl = import.meta.env.VITE_CONVEX_URL as string | undefined;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {convexUrl ? (
      <ConvexProvider client={new ConvexReactClient(convexUrl)}>
        <LiveApp />
      </ConvexProvider>
    ) : (
      <DemoApp />
    )}
  </StrictMode>,
);
