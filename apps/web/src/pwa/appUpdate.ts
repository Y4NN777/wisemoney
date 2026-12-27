type UpdateMoment = { touched: boolean; unlocked: boolean };

/**
 * What to do with a version that has finished downloading. Installing reloads the page, which locks the
 * space and drops whatever was being typed, so:
 * - nothing touched and the space closed: install at once, nobody loses anything;
 * - space open: say it is ready and let the user choose the moment;
 * - space closed but touched (a passphrase or the setup in progress): say nothing until it is open.
 */
export function updateStep({ touched, unlocked }: UpdateMoment): "install" | "offer" | "wait" {
  if (unlocked) return "offer";
  return touched ? "wait" : "install";
}

const TOUCH_EVENTS = ["pointerdown", "touchstart", "keydown"] as const;

/** Remembers whether the page was touched since it opened, or since the space was last locked. */
export function watchTouch(target: Pick<Window, "addEventListener"> = window) {
  let touched = false;
  for (const type of TOUCH_EVENTS) {
    target.addEventListener(type, () => { touched = true; }, { capture: true, passive: true });
  }
  return { touched: () => touched, reset: () => { touched = false; } };
}

type WatchedRegistration = Pick<ServiceWorkerRegistration, "waiting" | "installing" | "addEventListener">;

/** Calls back when a version is ready to take over: already waiting, or once its download ends. */
export function watchForNewVersion(registration: WatchedRegistration, isUpdate: () => boolean, onReady: () => void): void {
  const follow = (worker: ServiceWorker | null) => {
    worker?.addEventListener("statechange", () => {
      if (worker.state === "installed" && isUpdate()) onReady();
    });
  };
  if (registration.waiting != null) onReady();
  follow(registration.installing);
  registration.addEventListener("updatefound", () => follow(registration.installing));
}
