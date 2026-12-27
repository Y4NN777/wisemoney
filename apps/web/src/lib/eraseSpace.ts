import { db } from "@/db/schema.ts";
import { VAULT_HINT_KEY } from "./vaultHint.ts";

const APP_KEY = /^wisemoney/;
/** About the device or the service, not about the person's money: the look, the installed version, the help quota. */
const KEPT_KEY = /^wisemoney(\.theme\.|:last-build|\.help\.admission\.)/;

/**
 * Erases the space on this device for someone who can no longer open it. The database is emptied in
 * one transaction, so it is either all gone or untouched; reminders and preferences follow. The flag
 * that says a space exists goes last: other tabs watch it and close.
 */
export async function eraseSpace(): Promise<void> {
  await db.transaction("rw", db.tables, () => Promise.all(db.tables.map((table) => table.clear())));
  try {
    Object.keys(localStorage)
      .filter((key) => APP_KEY.test(key) && !KEPT_KEY.test(key) && key !== VAULT_HINT_KEY)
      .forEach((key) => localStorage.removeItem(key));
    localStorage.removeItem(VAULT_HINT_KEY);
  } catch {
    // Storage unavailable: nothing was kept there either.
  }
}
