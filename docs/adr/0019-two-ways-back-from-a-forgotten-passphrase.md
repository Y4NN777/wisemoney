# ADR-0019: Two ways back from a forgotten passphrase, both on the user's side

| Field    | Value |
| -------- | ----- |
| Status   | Accepted (2026-12-27, Y4NN) |
| Date     | 2026-12-27 |
| Diátaxis | Explanation |
| Source   | Y4NN 2026-12-27 (forgot their own passphrase: "there must be a way to recover"; agreed to both) |
| Binds    | `apps/web/src/crypto/keyManagement.ts`, `recoveryCode.ts`, `KeyMetaRecord`; INV-KEY-03; ARCHITECTURE §7; THREAT_MODEL D-KEY-01 |
| Amends   | ADR-0006: the passphrase is no longer the only root of trust, and losing it no longer has to lose the data |

## Context

Until now a forgotten passphrase meant erasing the space, unless a backup existed. Device unlock could
still open the space but could not put a new passphrase in place.

### Decision drivers

1. A person who forgets must not lose their data.
2. Nobody but the user can open the space: no server holds anything that helps.
3. Existing spaces keep working, without a migration.

## Decision

- **The master key never changes and data is never re-encrypted.** It is wrapped (AES-GCM) once more
  per way in, in `keyMeta`.
- **This device.** The WebAuthn wrap that already exists can now put a new passphrase in place. It is
  offered during setup when the device has a usable screen lock.
- **A recovery key.** 26 random characters (130 bits) and two check characters. HKDF-SHA-256 turns it into
  the wrapping key; a slow derivation adds nothing at that strength. It is offered during setup and in
  Settings › Security, copied, downloaded or written down, and in force only once taken.
- **Changing the passphrase.** The master key is unwrapped, proved against the verification token, then
  wrapped by `Argon2id(new passphrase, new salt)`, in one write. From then on the passphrase unwraps the
  key instead of being it. A space that never changed its passphrase has no such wrap and opens as before.

## Consequences

- Good: a forgotten passphrase costs nothing when one of the two exists.
- Bad: with neither, and no backup, the data is still lost. The setup lets people skip both.
- The recovery key plus the device opens the space. The screen and the file say so.
- The recovery key is not a backup: a lost device still needs one.
- **Accepted risk:** the master key is not rotated. An old copy of the browser's storage still opens with
  the passphrase or the recovery key of that time. Replacing them protects the current storage only.

## Alternatives considered

- **Reset by e-mail or SMS.** Needs a key on a server, so the operator could open people's data. Refused.
- **Re-encrypting everything under a new key.** Would close the accepted risk, but rewrites every record
  on phones that may stop midway. Can come later.
- **A key split between trusted people.** More to explain than the problem deserves today.
