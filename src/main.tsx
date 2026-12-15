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
        // Delete legacy static/precache entries so stale JS chunks are never served
        if ("caches" in window) {
          const keys = await caches.keys();
          await Promise.all(
            keys
              .filter(
                (k) =>
                  k.startsWith("ff-static") ||
                  k.startsWith("workbox-precache")
              )
              .map((k) => caches.delete(k))
          );
        }

        if (window.self !== window.top) return;

        const reg = await navigator.serviceWorker.register("/sw.js", {
          updateViaCache: "none",
        });

        reg.update().catch(() => {});
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") {
            reg.update().catch(() => {});
          }
        });
      } catch (err) {
        console.error("SW registration failed:", err);
      }
    });
  } else {
    navigator.serviceWorker.getRegistrations().then((regs) => {
      regs.forEach((r) => r.unregister());
    });
  }
}

createRoot(document.getElementById("root")!).render(<App />);

