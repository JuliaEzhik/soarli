import { AppShell, indexedDbStore, initFirebase, JobwiseProvider } from "@jobwise/ui";
import "@jobwise/ui/styles.css";
import { ReCaptchaV3Provider } from "firebase/app-check";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { firebaseConfig } from "./config.ts";

const env = import.meta.env;

const services = initFirebase({
  platform: "web",
  firebaseConfig,
  appCheckProvider: env.VITE_RECAPTCHA_SITE_KEY ? new ReCaptchaV3Provider(env.VITE_RECAPTCHA_SITE_KEY) : undefined,
  appCheckDebugToken: env.VITE_APPCHECK_DEBUG_TOKEN || undefined,
  local: indexedDbStore(),
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <JobwiseProvider services={services}>
      <AppShell demo={env.VITE_DEMO_EMAIL ? { email: env.VITE_DEMO_EMAIL, password: env.VITE_DEMO_PASSWORD ?? "" } : undefined} />
    </JobwiseProvider>
  </StrictMode>,
);
