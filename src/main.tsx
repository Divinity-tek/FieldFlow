import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import "./i18n";
import { startRuntimeAliasSync } from "./lib/helpAliasStore";
import { registerServiceWorker } from "./lib/registerSW";
import { installOfflineFetchInterceptor } from "./lib/offlineFetch";
import { startOfflineSync } from "./lib/offlineSync";

// Install the offline fetch interceptor BEFORE anything else creates a
// supabase client, so the supabase-js fetch goes through our wrapper.
installOfflineFetchInterceptor();
startOfflineSync();

startRuntimeAliasSync();
registerServiceWorker();

// Apply saved theme preference
if (localStorage.getItem("theme") === "dark") {
  document.documentElement.classList.add("dark");
}

// Force mobile browsers & installed PWAs to pick up new deployments immediately
if ("serviceWorker" in navigator) {
  if (import.meta.env.PROD) {
    let refreshing = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!refreshing) {
        refreshing = true;
        window.location.reload();
      }
    });

    window.addEventListener("load", async () => {
      try {
        // Delete legacy runtime JS/CSS cache from earlier builds
        if ("caches" in window) {
          await caches.delete("ff-static-assets");
        }

        const isInIframe = window.self !== window.top;
        if (isInIframe) return;

        const reg = await navigator.serviceWorker.register("/sw.js", {
          updateViaCache: "none", // Bypass mobile HTTP disk cache when checking sw.js
        });

        // Immediately check for an updated SW on load and when returning to the app
        reg.update().catch(() => {});
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") {
            reg.update().catch(() => {});
          }
        });
      } catch (err) {
        console.error("Service worker registration failed:", err);
      }
    });
  } else {
    // In dev mode, unregister any leftover SW
    navigator.serviceWorker.getRegistrations().then((regs) => {
      regs.forEach((r) => r.unregister());
    });
  }
}

createRoot(document.getElementById("root")!).render(<App />);

