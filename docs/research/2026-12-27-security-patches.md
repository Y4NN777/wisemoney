# Security patches of 2026-12-27

Reference · 2026-12-27

What the scan of `main` reported, and what was checked before each upgrade. Advisories come from
OSV.dev for the exact versions in the lockfile; dates and publishers from the npm registry and go.dev.

| Package | From → to | Advisories cleared | Published | Published by | Ships to the device |
| --- | --- | --- | --- | --- | --- |
| Go standard library | 1.26.10 → 1.26.12 | GO-2026-6859, -7037, -7039, -7049, -7051, -7052 | 1.26.12 on Docker Hub 2026-12-19 | Go project | No (edge, not deployed) |
| vite | 7.3.7 → 7.3.8 | GHSA-p4f5-76q4-ffq7 (critical) | 2026-11-09 | GitHub Actions, attested | No (dev server and build) |
| i18next | 26.3.1 → 26.3.4 | GHSA-6jcc-5g8w-32mx | 2026-06-30 | adrai | Yes |
| cross-spawn | 7.0.6 → 7.1.1 | GHSA-ghv9-86vm-4v8m (critical), GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f | 2026-11-28 | satazor | No |
| semver | 6.3.1 → 6.3.2, 7.8.x → 7.8.6 | GHSA-rfgr-cjwv-66j6 | 2026-11-02 | GitHub Actions, attested | No |
| terser | 5.48.0 → 5.51.3 | GHSA-6jpm-p5cq-9q44 | 2026-11-20 | fabiosantoscode | No |

No new package enters the tree, none has an install script, and each keeps its publisher and repository.

## Left open

- `glob` 11.1.0: GHSA-3g3m-2fjr-6pw4. Fixed in 13.0.7 and 14.0.2; `workbox-build` asks for glob 11.
- `minimatch` 10.2.5: GHSA-g3hv-75wg-m249 and GHSA-c859-jr93-m5j4. Fixed in 11.0.8; the TypeScript
  ESLint packages ask for 10.

Both run at build and lint time only, on patterns written in this repository. Their exceptions in
`osv-scanner.toml` ended on 2026-11-20 and were renewed on 2026-12-27, until 2027-02-28: by then the
parent packages have moved, or each one is judged again.
