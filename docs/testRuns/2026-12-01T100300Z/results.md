# Root detachment and union mold verification

Date: 2026-12-01, local app http://127.0.0.1:3000/app, isolated test origin.

- **PASS:** Imported supplied working model. Dragged Ellipse 01 from Lathe 01 onto the root drop target. It became a root and Lathe regained its Section slot, keeping Planar in Profile. Clicking Move to root also worked. Undo restored the model.
- **PASS:** Union 01 appears in the mold-source selector.
- **PASS (automated):** A union of two overlapping cylinders generates plaster parts and printable forms. Disconnected unions are rejected. Tree tests cover fixed and variadic parents, root-sibling drops, inherited transforms and multiple selected children.
- **UNSUPPORTED MODEL:** The supplied angled-spout union fails the radial cross-section constraint at 23.52 mm. The app displays an explicit layout error and retains the project. This is not a successful mold-generation result for that model. A different mold layout is still needed. [Screenshot](unionLayoutLimitation.png).
- Physical touch dragging is not verified in this run.

Reproduce: import `src/engine/fixtures/unionProject.json`, drag Ellipse onto Move to root, check the tree, Undo, open Add object → Slip casting molds, choose Union 01, Generate. The supported union is constructed reproducibly in `src/engine/unionMolds.test.ts`.

Validation: typecheck, ESLint, all 73 tests across 9 files, and production build passed. Changed files formatted with Prettier.
