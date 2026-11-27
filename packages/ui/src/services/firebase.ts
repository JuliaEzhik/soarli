import { RC_DEFAULTS, readRoutingConfig, type RoutingConfig } from "@jobwise/core";
import { getAI, GoogleAIBackend, type AI } from "firebase/ai";
import { initializeApp, type FirebaseApp, type FirebaseOptions } from "firebase/app";
import { CustomProvider, initializeAppCheck, type AppCheckOptions } from "firebase/app-check";
import { getAuth, type Auth } from "firebase/auth";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, type Firestore } from "firebase/firestore";
import { fetchAndActivate, getRemoteConfig, getValue, type RemoteConfig } from "firebase/remote-config";
import type { LocalStore } from "./localStore.ts";

export type Platform = "web" | "extension";

export interface Services {
  platform: Platform;
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  ai: AI;
  rc: RemoteConfig | null;
  local: LocalStore;
}

export interface InitOptions {
  platform: Platform;
  firebaseConfig: FirebaseOptions;
  /**
   * App Check attestation provider (web: ReCaptchaEnterpriseProvider). Omitted in the extension:
   * MV3 forbids loading the reCAPTCHA script, so it relies on the debug token.
   */
  appCheckProvider?: AppCheckOptions["provider"];
  /** App Check debug token (from a gitignored .env). `true` asks the SDK to generate one. */
  appCheckDebugToken?: string | boolean;
  local: LocalStore;
}

export function initFirebase(opts: InitOptions): Services {
  if (opts.appCheckDebugToken || !opts.appCheckProvider) {
    // Must be set before initializeAppCheck. Register the token under App Check → Apps → Manage debug tokens.
    self.FIREBASE_APPCHECK_DEBUG_TOKEN = opts.appCheckDebugToken || true;
  }
  const app = initializeApp(opts.firebaseConfig);
  initializeAppCheck(app, {
    provider: opts.appCheckProvider ?? new CustomProvider({ getToken: () => Promise.reject(new Error("App Check: debug token only")) }),
    isTokenAutoRefreshEnabled: true,
  });

  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
  const ai = getAI(app, { backend: new GoogleAIBackend(), useLimitedUseAppCheckTokens: true });

  let rc: RemoteConfig | null = null;
  try {
    rc = getRemoteConfig(app);
    rc.settings.minimumFetchIntervalMillis = 60 * 60 * 1000;
    rc.defaultConfig = { ...RC_DEFAULTS };
  } catch {
    rc = null;
  }

  return { platform: opts.platform, app, auth: getAuth(app), db, ai, rc, local: opts.local };
}

export async function loadRoutingConfig(rc: RemoteConfig | null): Promise<RoutingConfig> {
  if (!rc) return RC_DEFAULTS;
  try {
    await fetchAndActivate(rc);
  } catch {
    /* offline: cached or default values */
  }
  return readRoutingConfig((k) => {
    const v = getValue(rc, k);
    return v.getSource() === "static" ? undefined : v.asString();
  });
}
