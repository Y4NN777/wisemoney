/**
 * Consent per feature, kept in localStorage.
 *
 * NFR-MOD-03: the only module that reads or writes consent.
 * INV-EGR-02: consent given to one feature never extends to another.
 * In managed mode this is information for the screens: the edge enforces the limit (INV-EGR-03a). With the user's
 * own key nothing stands behind it (INV-EGR-03b). An absent state counts as not granted (M-EGR-02).
 */

/** Per-feature consent level. Redacted is the default and the fallback. */
type ConsentLevel = "NotPrompted" | "Redacted" | "FullGranted";

const STORAGE_KEY_PREFIX = "wisemoney:consent:";
const HELP_PROVIDER_CONSENT_KEY = "wisemoney.help.google-consent.v1";
const HELP_PROVIDER_CONSENT_VERSION = 1;
/** The literacy tutor has its own consent: INV-EGR-02, FR-LRN-10 (ADR-0013). */
const LEARN_PROVIDER_CONSENT_KEY = "wisemoney.learn.google-consent.v1";
const LEARN_PROVIDER_CONSENT_VERSION = 1;

/** "NotPrompted" when no choice was made yet, so the screen asks; an unknown value falls back to "Redacted". */
export function getConsentLevel(featureId: string): ConsentLevel {
  const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${featureId}`);
  if (raw === "FullGranted") return "FullGranted";
  if (raw === "NotPrompted") return "NotPrompted";
  if (raw === null) return "NotPrompted";
  return "Redacted";
}

/** FullGranted only has an effect with the user's own key: the managed edge stays redacted-only. */
export function setConsentLevel(featureId: string, level: ConsentLevel): void {
  localStorage.setItem(`${STORAGE_KEY_PREFIX}${featureId}`, level);
}

/** The assertion key is what older versions stored beside the choice. */
export function revokeConsent(featureId: string): void {
  localStorage.setItem(`${STORAGE_KEY_PREFIX}${featureId}`, "Redacted");
  localStorage.removeItem(`${STORAGE_KEY_PREFIX}${featureId}:assertion`);
}

export function clearAllConsent(): void {
  const keys = Object.keys(localStorage).filter((k) =>
    k.startsWith(STORAGE_KEY_PREFIX)
  );
  for (const key of keys) {
    localStorage.removeItem(key);
  }
  localStorage.removeItem(HELP_PROVIDER_CONSENT_KEY);
  localStorage.removeItem(LEARN_PROVIDER_CONSENT_KEY);
}

/** Versioned disclosure acceptance for the public Google-powered help chat. */
export function hasHelpProviderConsent(storage: Pick<Storage, "getItem"> = localStorage): boolean {
  try {
    const raw = storage.getItem(HELP_PROVIDER_CONSENT_KEY);
    if (raw == null) return false;
    const parsed = JSON.parse(raw) as { version?: unknown; accepted?: unknown };
    return parsed.version === HELP_PROVIDER_CONSENT_VERSION && parsed.accepted === true;
  } catch {
    return false;
  }
}

export function grantHelpProviderConsent(storage: Pick<Storage, "setItem"> = localStorage): void {
  storage.setItem(HELP_PROVIDER_CONSENT_KEY, JSON.stringify({
    version: HELP_PROVIDER_CONSENT_VERSION,
    accepted: true,
  }));
}

export function hasLearnProviderConsent(storage: Pick<Storage, "getItem"> = localStorage): boolean {
  try {
    const raw = storage.getItem(LEARN_PROVIDER_CONSENT_KEY);
    if (raw == null) return false;
    const parsed = JSON.parse(raw) as { version?: unknown; accepted?: unknown };
    return parsed.version === LEARN_PROVIDER_CONSENT_VERSION && parsed.accepted === true;
  } catch {
    return false;
  }
}

export function grantLearnProviderConsent(storage: Pick<Storage, "setItem"> = localStorage): void {
  storage.setItem(LEARN_PROVIDER_CONSENT_KEY, JSON.stringify({ version: LEARN_PROVIDER_CONSENT_VERSION, accepted: true }));
}
