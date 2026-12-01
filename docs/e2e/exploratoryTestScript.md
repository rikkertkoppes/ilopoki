# Local exploratory end-to-end test script

Use this manual script for a repeatable browser session. It is not an automated Playwright test suite. Record actual outcomes separately; do not mark a case passed just because its button was clicked.

## Setup

1. Run `npm run dev` from the repository root. Open `http://127.0.0.1:3000/` in a dedicated test browser profile. Keep the existing localhost session untouched.
2. Save any project you need before testing. These steps intentionally replace the test origin's project. Local storage is scoped to the origin and may contain a previous test project.
3. Set a desktop viewport of 1280 × 800. For mobile checks use 390 × 844; also repeat on a physical phone when available.
4. Open `/app`, wait until the saved project has hydrated, and import `fixtures/loftProject.json` using Project actions → Open project. This is the six-circle example without a ruler. Click Fit model. The lathe and invalid-import fixtures are in the same folder.
5. Create `docs/testRuns/<UTC timestamp>/results.md` and a `screenshots/` subfolder. Record commit, package version, URL, browser, viewport, start/end time, and pre-existing state. Preserve screenshots for failures and representative correct output.

## Cases

### E01 — Landing page and route navigation

Open `/`. Follow the mold and form guide anchors. Inspect the four guide images, name explanation, and support link target. Click Open studio.

Expected: all four images load; anchors reach the named section; studio opens at `/app`; no horizontal overflow. Do not follow the donation payment flow.

### E02 — Profile edit

Import the loft fixture. Select Circle 03; change Radius from 54 to 60 and blur the input. Click Fit model.

Expected: parameter reads 60 and the loft silhouette changes. Capture the model and parameter together.

### E03 — Undo and redo

After E02, click Undo and then Redo.

Expected: Radius returns to 54, then 60. The model remains visible and the object tree remains intact.

### E04 — Invalid numeric input

Enter -1 in Circle 03's Radius and blur.

Expected: the invalid radius is not committed; the last valid value remains and the model is usable. Record whether feedback is understandable.

### E05 — Autosave and reload

With Radius 60, reload. Wait for hydration before reading values; the initial server-rendered example is not the final restored state.

Expected: Circle 03 remains at 60. Undo history may reset on reload.

### E06 — Mold invalidation survives reload

Generate a mold using + → Slip casting molds… → Generate mold. Select Circle 03 and change Radius to 61. Confirm the assemblies disappear and the message asks to generate a new mold. Reload and wait for hydration.

Expected: the explicit “Generate a new mold” requirement remains consistent across refresh. If the intended behavior is automatic regeneration, document that policy and reconcile the message. Record both before/after screenshots. Do not infer stale geometry solely from the assemblies reappearing.

### E07 — Incomplete lathe construction

Import the loft fixture. Select only Circle 03 and choose + → Lathe.

Expected: a draft lathe may contain one curve and an explicit empty argument slot. Circle 03 moves out of the loft; Undo restores the original hierarchy. Open the casting dialog and verify the incomplete lathe is excluded from eligible vase exteriors. Close the dialog and Undo.

### E08 — Three-piece plaster mold

Import the loft fixture (or continue after restoring it). Open Slip casting molds…, select Loft 01, set Radial pieces to 3, and retain gypsum wall 20 mm, sheet thickness 3 mm, hole diameter 13.5 mm. Generate. Expand Plaster mold, hide Printable forms, and Fit model.

Expected: side 01, side 02, side 03, and base are present. Exploded plaster geometry is visible around the vase. Capture this as a reference, not as proof of manufacturing suitability.

### E09 — Printable forms and explosion

Generate a mold from the loft fixture. Hide Plaster mold, select Printable forms. Focus its Explode slider; use Home (0%) and End (100%), then Fit model.

Expected: slider/status agree at both endpoints; the forms assemble and separate visibly. Capture the exploded form reference.

### E10 — Export delivery

Select Plaster mold and click Download STLs (ZIP).

Expected: an actual ZIP arrives. Open it and verify expected STL filenames; check each STL is nonempty and can be opened in a mesh viewer. Also test Save project → reopen the downloaded JSON, and Export project → inspect object/, molds/, forms/, and JSON entries in a subsequent full export run.

A download event timeout in an automation browser is **blocked/unconfirmed**, not proof of an app failure. Record the browser state and any error. Never equate a click or lack of console errors with a successful download.

### E11 — Invalid project import

With a valid model open, use Open project to choose `fixtures/invalidProject.json`.

Expected: import is rejected, the existing tree/model is retained, and the message explains in plain language that the file is unsupported or invalid. Capture the message, then dismiss it.

### E12 — Valid lathe project import

Open `fixtures/latheProject.json`; click Fit model.

Expected: Lathe 01 contains Circle 01 and Ellipse 01, Reference radius is 30, and the rounded ring form renders. Toggle Wireframe and back to Solid; verify the active state changes. Reload and wait for hydration to confirm the imported project persists.

### E13 — Mobile parameters and menu

At 390 × 844 on the lathe fixture, open Edit Ellipse 01 parameters. Check X radius 15, Y radius 45, Translation X/Z 45, Rotation X 90. Return with Back to object tree. Scroll the **page**, not the 3D canvas, to the header; Fit model and open Project actions.

Expected: parameter panel is reachable, back navigation works, model remains visible, and all project menu labels stay on one line. About is below a separator; the current version is centered beneath it. No horizontal overflow. Capture the open menu.

Note: scrolling over the canvas zooms the model. An offscreen-header locator click can be inconclusive because the parameter panel scrolls into view; retest with the header visibly onscreen before filing a touch/menu defect.

### E14 — Keyboard About navigation

From the focused Project actions trigger, press ArrowUp, then Enter.

Expected: the About link receives focus and opens `/`. Check mobile landing layout for horizontal overflow.

### E15 — New project and recovery

With the loft and generated forms present, choose New project, then Undo.

Expected: New project clears the design (a vertical ruler may remain). Undo restores the loft and generated assemblies.

## Reporting and cleanup

Record PASS, FAIL, or BLOCKED per case with observed values and evidence links. Separate functional defects from usability findings and tool limitations. Include exact repro steps and severity for each finding. Mention untested paths explicitly (physical touch devices, browser variants, downloads not inspected, complex geometry, fabrication).

Restore temporary viewport overrides. Leave test data only in the dedicated test origin/profile. Run repository checks as required by AGENTS.md; report them separately from browser testing. Do not fix findings within a test-only run without explicitly recording changes and retesting the affected flow.

## Planar profiles and independent lathe slots

1. Start a new disposable project. Add Lathe with no selection. Expect two empty slots: Section (u), Profile (v).
2. Add Triangular, then with it selected add Planar. Expect a curve wrapping Triangular, default XY vectors `(1,0,0)` and `(0,1,0)`.
3. Choose each of XY, YX, XZ, ZX, YZ, ZY; verify the ordered basis vectors change accordingly. Choose ZX, set vector 1 Z to 120 and Offset to 3. Expect the dropdown to show Custom after editing a vector.
4. Drag Planar onto Lathe's Profile slot **before** filling Section. Reload and wait for saved state to restore. Expect Profile retained and Section still empty.
5. Add Circle. Click the empty Section slot and choose Circle. Fit model. Expect an open-topped angular vase, with Circle first and Planar second in the tree. Reference: `../testRuns/2026-12-01T092955Z/triangularLathe.png`.
6. Undo/redo attaching, and remove or move the section. Expect the remaining curve to stay in Profile. Try dropping Triangular directly: expect a curve requirement error, with the tree unchanged.
7. On a 390 × 844 viewport, open Planar parameters. Verify all six vector coordinates and the plane selector fit and can be edited. Test long-press dragging onto empty slots on a physical touch device.
8. Repeat the plane preset controls on Polar with a scalar radius. It should keep the existing phase and offset behavior in the chosen plane.

## Regression checks after the first exploratory run

- Generate a mold from the loft fixture, edit Circle 03 radius to 61, then reload. After hydration, radius remains 61, the generated assemblies remain absent, and “Design changed. Generate a new mold.” remains visible. Regeneration is explicit.
- Open `fixtures/invalidProject.json`. Expect a short human-readable error, no schema JSON, and the current project unchanged.
