# Exploratory E2E results — 2026-12-01

## Run context

- Browser session: 2026-12-01 02:38:12–02:42:08 UTC (03:38–03:42 CET); documentation/checks completed afterward.
- Tested commit: `cc818901f93f20302d9503e78a1a7c1a0cae04d0`; package version `0.1.1`.
- Target: existing Next.js development server at `http://127.0.0.1:3000`, routes `/` and `/app`.
- Browser: Codex in-app desktop browser. Explicit test sizes: 1280 × 800 and 390 × 844. This was responsive testing, **not Android/iOS touch testing**. Some later desktop captures use the restored browser default size.
- Script: [reproduction steps](../../e2e/exploratoryTestScript.md). Fixtures: [loft](../../e2e/fixtures/loftProject.json), [lathe](../../e2e/fixtures/latheProject.json), [invalid](../../e2e/fixtures/invalidProject.json).
- Initial test-origin storage already contained the standard six-circle loft, ruler, and a generated mold. Radius 54 was the starting value. Later tests explicitly imported the committed fixtures. The existing localhost tab was not manipulated. Final test-origin state is the restored loft with generated forms after undoing New project.
- No application code was changed. Findings below remain open. No production deployment was performed.

## Outcome

**15 cases: 12 PASS, 2 FAIL (one behavior inconsistency, one usability finding), 1 BLOCKED.** Passing visual references confirm the tested UI state only, not mesh watertightness or physical manufacturability.

| Case                   | Result    | Observation                                                                                                                                                                                                                         |
| ---------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E01 Landing            | PASS      | Mold anchor reached `#molds`; all four screenshots loaded; `/app` navigation worked; no overflow.                                                                                                                                   |
| E02 Profile edit       | PASS      | Circle 03 changed 54 → 60; parameter and loft remained visible.                                                                                                                                                                     |
| E03 History            | PASS      | Undo returned 54; Redo returned 60.                                                                                                                                                                                                 |
| E04 Invalid number     | PASS      | Entering -1 and blurring retained 60; no invalid radius was committed.                                                                                                                                                              |
| E05 Persistence        | PASS      | Radius 60 restored after hydration. The initial server HTML briefly showed 54; this was not treated as the final state.                                                                                                             |
| E06 Mold reload policy | FAIL      | Radius change removed assemblies and asked for regeneration; refresh restored assemblies without Generate mold. Reproduced again at radius 61. See F01.                                                                             |
| E07 Draft lathe        | PASS      | One selected curve produced a draft lathe with an explicit empty argument slot. Incomplete lathe was excluded from casting sources. Undo restored the loft hierarchy.                                                               |
| E08 Three-piece mold   | PASS      | Explicit count 3 produced side 01/02/03 plus base. Plaster rendered with forms hidden.                                                                                                                                              |
| E09 Form explosion     | PASS      | Printable forms slider accepted 0 and 100; separated tooling rendered and Fit model framed it.                                                                                                                                      |
| E10 Export             | BLOCKED   | Clicked Download STLs (ZIP), but browser download-event wait timed out after 3000 ms. No app error or extra tab observed. No downloaded archive was available through the tool to inspect. Save/export round trips remain untested. |
| E11 Invalid import     | FAIL (UX) | Project was correctly preserved, but error showed a large raw schema-validation JSON array. See F02.                                                                                                                                |
| E12 Valid import       | PASS      | Lathe fixture loaded with Reference radius 30 and both child curves; rounded ring rendered. Wireframe became pressed, then Solid was restored. Reload restored the imported lathe.                                                  |
| E13 Mobile             | PASS      | Ellipse parameters opened with X radius 15; Back to object tree worked. Visible-header menu opened with single-line labels, About and v0.1.1; no horizontal overflow.                                                               |
| E14 About keyboard     | PASS      | ArrowUp then Enter from menu trigger navigated to `/`; mobile landing had no overflow.                                                                                                                                              |
| E15 New/Undo           | PASS      | New project left a ruler and cleared the design. Undo restored Loft 01 and Printable forms.                                                                                                                                         |

## F01 — Mold invalidation is lost on reload

**Severity: medium.** This conflicts with the immediate message and documented workflow. It is not evidence that old/stale mesh triangles are reused.

Reproduce: import loft fixture → generate mold → change Circle 03 Radius to 61 → blur → observe assemblies disappear and “Design changed. Generate a new mold.” → reload → wait for hydration. Radius stays 61, but Plaster mold and Printable forms return without an explicit generation action.

Expected: preserve the invalidated state, or consistently communicate and apply automatic regeneration. Actual: behavior depends on whether the page has been refreshed.

Source inspection supports a likely cause: `src/engine/project.ts` serializes mold settings without the original geometry key, then reconstructs the recipe with the current geometry key on import. This is a diagnosis to confirm in a fix, not a separately executed geometry comparison.

Before reload:

![Invalidated mold after geometry edit](screenshots/07-mold-invalidated.png)

After reload:

![Failure: mold assemblies reappear at radius 61](screenshots/08-failure-mold-restored.png)

## F02 — Invalid import exposes raw validation JSON

**Severity: low, usability.** Data protection passed: the valid model and three-piece mold remained intact.

Reproduce: with a valid project open, Project actions → Open project → `invalidProject.json`. The toast contains schema internals (`code`, `values`, `path`, and multiple validation errors), spanning nearly the full desktop width.

Expected: a concise explanation such as “This is not a supported ilo poki project file,” with details optional. Actual: raw JSON is the primary feedback.

![Failure: raw JSON error toast](screenshots/06-invalid-import-message.png)

## Correct-output references

### Three-piece plaster mold

The three radial sides and separate base are visible in both tree and viewport.

![Three-piece plaster mold](screenshots/04-three-piece-mold.png)

### Lathe fixture

The circle section and ellipse profile produce the expected rounded ring preview.

![Imported lathe](screenshots/09-lathe-import.png)

### Mobile menu

Header visibly onscreen; model fitted; all labels fit on one line.

![Mobile menu](screenshots/11-mobile-menu-top.png)

### Exploded printable forms

The selected assembly is visible with Explode at 100%.

![Exploded forms](screenshots/12-exploded-forms.png)

## Additional evidence and limitations

- [Export click state](screenshots/05-export-unconfirmed.png): evidence of the UI at the blocked step, not proof of download success or failure.
- [Parameter panel](screenshots/10-mobile-parameters.png): this capture shows the mobile parameters. The first menu click while the header was offscreen was inconclusive; the visible-header test passed.
- [Draft lathe](screenshots/03-draft-lathe.png): an incomplete one-argument lathe is supported and was not classified as invalid.
- [Landing](screenshots/01-landing.png), [edited loft](screenshots/02-edited-loft.png).
- [Browser warnings/errors](browserErrors.json): captured log list was empty. This does not substitute for a network trace or prove there were no transient errors.
- Physical-device touch gestures, LAN access in this run, Safari/Firefox, project-save round trip, archive contents, complex unions, stress/performance, printability, and real casting were not verified.
- New test fixtures and screenshots are retained for repeatability. Browser viewport override was reset. No production state was touched.

## Repository checks

`npm run check` passed: TypeScript, ESLint, all 50 unit tests in 5 files, and the Next.js production build. Prettier formatted the test script, fixtures, and report; `git diff --check` passed. These checks are independent of the browser results and do not resolve F01/F02 or the blocked download check.
