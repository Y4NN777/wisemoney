import { describe, expect, it, vi } from "vitest";
import { updateStep, watchForNewVersion, watchTouch } from "./appUpdate.ts";

describe("what to do with a new version", () => {
  it("installs it while nothing has been touched and the space is closed", () => {
    expect(updateStep({ touched: false, unlocked: false })).toBe("install");
  });

  it("offers it once the space is open", () => {
    expect(updateStep({ touched: true, unlocked: true })).toBe("offer");
    expect(updateStep({ touched: false, unlocked: true })).toBe("offer");
  });

  it("never interrupts someone typing a passphrase or setting up", () => {
    expect(updateStep({ touched: true, unlocked: false })).toBe("wait");
  });
});

describe("touch watch", () => {
  it("remembers a touch until it is reset", () => {
    const target = new EventTarget();
    const watch = watchTouch(target);
    expect(watch.touched()).toBe(false);
    target.dispatchEvent(new Event("keydown"));
    expect(watch.touched()).toBe(true);
    watch.reset();
    expect(watch.touched()).toBe(false);
    target.dispatchEvent(new Event("pointerdown"));
    expect(watch.touched()).toBe(true);
  });
});

describe("new version watch", () => {
  const worker = (state: string) => Object.assign(new EventTarget(), { state }) as unknown as ServiceWorker & { state: string };
  const registration = (parts: { waiting?: ServiceWorker; installing?: ServiceWorker }) =>
    Object.assign(new EventTarget(), { waiting: null, installing: null, ...parts }) as unknown as ServiceWorkerRegistration & { installing: ServiceWorker | null };

  it("sees a version that was already waiting", () => {
    const onReady = vi.fn();
    watchForNewVersion(registration({ waiting: worker("installed") }), () => true, onReady);
    expect(onReady).toHaveBeenCalledOnce();
  });

  it("sees one found later, only when its download ends", () => {
    const onReady = vi.fn();
    const target = registration({});
    watchForNewVersion(target, () => true, onReady);
    const incoming = worker("installing");
    target.installing = incoming;
    target.dispatchEvent(new Event("updatefound"));
    expect(onReady).not.toHaveBeenCalled();
    incoming.state = "installed";
    incoming.dispatchEvent(new Event("statechange"));
    expect(onReady).toHaveBeenCalledOnce();
  });

  it("does not call the very first install an update", () => {
    const onReady = vi.fn();
    const first = worker("installed");
    watchForNewVersion(registration({ installing: first }), () => false, onReady);
    first.dispatchEvent(new Event("statechange"));
    expect(onReady).not.toHaveBeenCalled();
  });
});
