# Follow-up verification — 2026-12-01 09:29:55 UTC

Target: local development app at http://127.0.0.1:3000/app. Isolated from the user's localhost storage. In-app Chromium, desktop 1280 × 720 and mobile viewport 390 × 844.

| Check                      | Result | Evidence                                                                                                                                                                                                 |
| -------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Empty Lathe                | PASS   | Separate Section and Profile empty controls visible.                                                                                                                                                     |
| Triangular → Planar        | PASS   | Wrapper created, XY default shown. ZX preset set vectors, custom height 120 and offset 3 applied.                                                                                                        |
| Profile-first desktop drag | PASS   | Planar dropped into Profile; Section remained empty. Reload preserved that placement.                                                                                                                    |
| Click-to-fill Section      | PASS   | Chose Circle using slot dialog; lathe rendered correctly. [Reference](triangularLathe.png).                                                                                                              |
| Mobile parameter layout    | PASS   | Six coordinates and preset control fit at 390 px. [Reference](mobilePlaneControls.png). Viewport simulation, not physical touch testing.                                                                 |
| F01 mold persistence       | PASS   | Generated loft mold, changed Circle 03 radius to 61, reloaded. After hydration radius remained 61, assemblies stayed absent, and regeneration warning persisted. [Reference](moldInvalidationFixed.png). |
| F02 invalid project        | PASS   | Concise error, existing triangular lathe retained. [Reference](invalidImportFixed.png).                                                                                                                  |
| Browser errors             | PASS   | No captured warnings/errors during the new curve flow.                                                                                                                                                   |

Unit coverage includes all six ordered plane bases for both functions, open Planar endpoints, scalar rejection, profile-first attachment/serialization/removal, mold invalidation persistence, and invalid-file messages. Final checks passed: TypeScript, ESLint, all 62 unit tests across 7 files, and the Next.js production build. Prettier was applied to changed files; git diff whitespace validation passed.

The earlier ZIP download-event timeout remains a verification limitation; it was not evidence of an application defect. This follow-up does not claim that browser download delivery or physical mobile dragging was verified. The engine's existing STL/export tests remain in the full suite.

Reproduction: [test script](../../e2e/exploratoryTestScript.md), sections “Planar profiles and independent lathe slots” and “Regression checks after the first exploratory run”.
