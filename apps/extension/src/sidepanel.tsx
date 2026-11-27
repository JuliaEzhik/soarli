import { AppShell, chromeStorageStore, initFirebase, JobwiseProvider } from "@jobwise/ui";
import "@jobwise/ui/styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { firebaseConfig } from "../../web/src/config.ts";
import { AnalyzePage } from "./AnalyzePage.tsx";

const env = import.meta.env;

const services = initFirebase({
  platform: "extension",
  firebaseConfig,
  appCheckDebugToken: env.VITE_APPCHECK_DEBUG_TOKEN || true,
  local: chromeStorageStore(),
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <JobwiseProvider services={services}>
      <AppShell
        compact
        demo={env.VITE_DEMO_EMAIL ? { email: env.VITE_DEMO_EMAIL, password: env.VITE_DEMO_PASSWORD ?? "" } : undefined}
        extraTabs={[{ id: "page", label: "This page", render: () => <AnalyzePage /> }]}
      />
    </JobwiseProvider>
  </StrictMode>,
);
