import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useRegisterSW } from "virtual:pwa-register/react";
import { getCachedMasterKey } from "@/vault/vaultUnlocked.ts";
import { openUpdates } from "@/releases/navigation.ts";
import { PRODUCT_VERSION } from "@/releases/releaseNotes.ts";
import { updateStep, watchForNewVersion, watchTouch } from "./appUpdate.ts";
import { currentBuildId, takeUpdateNotice } from "./buildIdentity.ts";
import { notifyReminderQueueUpdated, registerReminderPeriodicSync } from "./reminderQueue.ts";

/** A check is a conditional GET of the worker script, answered 304 when nothing changed. */
const CHECK_INTERVAL_MS = 60 * 1000;
const UPDATED_NOTICE_MS = 8_000;
const OFFER_TOAST_ID = "app-update";

const touch = watchTouch();

/** Checks at opening, every minute, on return to the app and when the connection comes back. */
function useUpdateChecks(registration: ServiceWorkerRegistration | null): void {
  useEffect(() => {
    if (registration == null) return;
    // Best effort: a check that fails offline is made again later.
    const check = () => { void registration.update().catch(() => undefined); };
    const checkWhenVisible = () => { if (document.visibilityState === "visible") check(); };
    check();
    const interval = window.setInterval(check, CHECK_INTERVAL_MS);
    document.addEventListener("visibilitychange", checkWhenVisible);
    window.addEventListener("focus", check);
    window.addEventListener("online", check);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", checkWhenVisible);
      window.removeEventListener("focus", check);
      window.removeEventListener("online", check);
    };
  }, [registration]);
}

/**
 * Keeps WiseMoney up to date: downloads in the background, then installs or offers the new version
 * (the rule is in appUpdate.ts), and says once, after the unlock, that the app changed.
 */
export default function AppUpdater({ vaultUnlocked }: { vaultUnlocked: boolean }) {
  const { t } = useTranslation();
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);
  /** Counts the times a version became ready, so a takeover asks again after "Later". */
  const [readyCount, setReadyCount] = useState(0);
  const markReady = useCallback(() => setReadyCount((count) => count + 1), []);
  const reloadOnTakeover = useRef(false);
  const declined = useRef(false);

  useRegisterSW({
    immediate: true,
    onRegisteredSW(_url, registered) {
      if (registered == null) return;
      setRegistration(registered);
      notifyReminderQueueUpdated(registered);
      void registerReminderPeriodicSync(registered);
      watchForNewVersion(registered, () => navigator.serviceWorker.controller != null, markReady);
    },
    // Without this callback the plugin reloads the page when a new worker takes control.
    onNeedReload() {},
  });
  useUpdateChecks(registration);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    let controlled = navigator.serviceWorker.controller != null;
    const onTakeover = () => {
      if (reloadOnTakeover.current) window.location.reload();
      // Another window installed it and the old files are gone: this page must reload soon, so it asks
      // again even after "Later".
      else if (controlled) {
        declined.current = false;
        markReady();
      }
      controlled = true;
    };
    navigator.serviceWorker.addEventListener("controllerchange", onTakeover);
    return () => navigator.serviceWorker.removeEventListener("controllerchange", onTakeover);
  }, [markReady]);

  const install = useCallback(() => {
    const waiting = registration?.waiting;
    if (waiting == null) {
      window.location.reload();
      return;
    }
    reloadOnTakeover.current = true;
    waiting.postMessage({ type: "SKIP_WAITING" });
  }, [registration]);

  const wasUnlocked = useRef(false);
  useEffect(() => {
    // The gate reports "closed" for a moment on the way back from a public page; the kept key says otherwise.
    const unlocked = vaultUnlocked || getCachedMasterKey() != null;
    if (wasUnlocked.current && !unlocked) {
      touch.reset();
      declined.current = false;
    }
    wasUnlocked.current = unlocked;
    if (readyCount === 0) return;
    const step = updateStep({ touched: touch.touched(), unlocked });
    if (step === "install") install();
    else if (step === "offer" && !declined.current) {
      toast(t("app.updateReady"), {
        id: OFFER_TOAST_ID,
        description: t("app.updateReadyDetail"),
        duration: Infinity,
        action: { label: t("app.updateNow"), onClick: install },
        // Put off, it installs when the space is next locked.
        cancel: { label: t("app.updateLater"), onClick: () => { declined.current = true; } },
      });
    }
    else if (step === "wait") toast.dismiss(OFFER_TOAST_ID);
  }, [install, readyCount, t, vaultUnlocked]);

  useEffect(() => {
    if (!vaultUnlocked || !takeUpdateNotice(currentBuildId())) return;
    toast.success(t("app.updated"), {
      duration: UPDATED_NOTICE_MS,
      action: { label: t("app.viewUpdates"), onClick: () => openUpdates(PRODUCT_VERSION) },
    });
  }, [t, vaultUnlocked]);

  return null;
}
