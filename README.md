# ilo poki

A parametric vase and slip-casting workshop, rebuilt as a Next.js App Router application with React, strict TypeScript, and CSS Modules. It runs locally and can be deployed directly to Vercel. Designing, rendering, project storage, and exports happen in the browser; no account, database, API keys, or backend service is required.

## Run and deploy

Use Node.js 22 or newer and npm.

```sh
npm ci
npm run dev
```

Open <http://localhost:3000>. For a production build, run `npm run build`, then `npm start`.

Import this Git repository into Vercel, choose **Next.js**, and leave the install/build/output defaults. The project root is this directory (`ilopoki` if deploying from a parent repository). No environment variables are needed. Deployment is separate from this source migration; no deployment has been created automatically.

## Design principles

The project document is the source of truth. Geometry is derived from it, rather than stored in UI elements or generated HTML. Every dimension is in millimeters, rotation is in degrees, and phase is in turns. Ruler length is displayed in centimeters.

The object tree is a composition of typed functions: scalars, tuples, curves, parametric surfaces, and mesh surfaces. Operations validate their inputs. Child order matters for lofts, lathes, and subtraction. Transforms apply in local coordinates; removing a wrapper retains the inherited transforms of its children. Copies are independent; clones resolve their source by ID and follow later source edits.

Edits are immutable commands. Undo/redo stores project snapshots, with a continuous numeric drag grouped into one edit. Selection and camera gestures do not consume history. Project imports are validated before replacing the working document. Generated molds are keyed to the source geometry and disappear when that geometry changes, preventing stale fabrication exports.

The visual reference is the original [ilo poki app](https://forma-vase-workshop.alive-puppy-1919.chatgpt.site/). The rebuild preserves its layout, icons, palette, materials, WebGL shading, and camera behavior. CSS is scoped to components, with shared color tokens in `globals.css`.

## Source layout

| Directory                      | Responsibility                                                                           |
| ------------------------------ | ---------------------------------------------------------------------------------------- |
| `src/app`                      | Next.js routes, metadata, global tokens                                                  |
| `src/components/ComponentName` | React UI and colocated `ComponentName.module.css`                                        |
| `src/hooks`                    | Editor state, history, persistence, gesture coordination, engine calls                   |
| `src/engine/operations`        | Parametric curves, surfaces, arithmetic, transforms                                      |
| `src/engine`                   | Graph edits, clone resolution, validation, sampling orchestration, scene and exports     |
| `src/engine/kernels`           | Shells, mesh union, slip-casting molds, sheet joints, reservoirs, STL and ZIP algorithms |
| `src/rendering`                | Camera projection, picking, drawing, GPU resource lifecycle and software fallback        |
| `src/services`                 | Browser file download adapter                                                            |

Components access the engine through hooks. Hooks use the public `src/engine/index.ts` facade. The engine has no React, Next.js, DOM, or storage dependencies. ESLint enforces these import boundaries. Rendering consumes finished meshes; it does not construct vase or mold geometry.

The numerical fabrication kernels and GPU shader implementation were retained from the original application, reformatted, and isolated behind typed declarations. These are readable JavaScript ES modules, not bundled distribution files. Application code, parametric operations, graph commands, orchestration, and the rendering adapter are TypeScript. Retaining those algorithms preserves fabrication behavior while allowing later kernel conversions to be reviewed and tested individually.

Component names and their folders use PascalCase; other source filenames use camelCase, apart from framework/tool conventions. Prettier uses four spaces, blank lines separate functions, and imports are grouped as external packages, `@/` imports, relative imports, and CSS Modules.

## Workshop features

- Circle, ellipse, regular polygon with bulge, polar mapping, sine and triangular waves, scalar/tuple constants, sum and ordered difference.
- Smooth or linear lofts, section/profile lathes, mesh unions, bottom/top caps, wall thickness, and glazed loft materials.
- Ordered arguments, drag-and-drop nesting/reordering, compatible-argument picker, independent copies, linked clones, visibility, and multiple selection.
- A vertical ruler, scale cube, and tea reference. A new project starts with a ruler; first launch includes an example vase.
- Orbit about the picked geometry, pan, cursor-centered zoom, pinch gestures, fit, solid/wireframe modes, selection outlines, and individual ground shadows. Hold Shift to pan. On mobile, the viewport stays above the editor and shrinks while scrolling; use the row chevron to edit parameters and long-press for selection/dragging.
- Numeric fields accept typing or dragging horizontally/vertically. Shift gives finer adjustment. Ctrl/Command-Z undoes; Ctrl/Command-Shift-Z redoes. Alt-Up/Down reorders a focused tree item among compatible siblings.
- Slip-casting molds with automatic or explicit 2–12 radial pieces, gypsum wall and sheet thickness, retainer holes, registration dowels, separate liners/reservoirs, slanted-foot forms, sheet joints, and independent mold/form explode controls.
- Project JSON, binary STL, and ZIP exports. Project bundles include `object/`, `molds/`, `forms/`, and the project document. Sheet parts include millimeter SVG cutting profiles and printable flat geometry.

## Persistence and compatibility

Save/open uses the original `forma-project` version 1 JSON format. Legacy wave offsets, visibility, view settings, and exploded layouts are migrated. The original source folder and its Git history remain independent and untouched.

Autosave uses `ilopoki-project-v1` in local storage and reads `forma-v1` when migrating an existing same-origin installation. Browser storage is origin-specific: moving from the hosted original to localhost or Vercel requires **Save project** in the old app and **Open project** in the new one. Exported JSON is the portable backup. ZIP bundles contain JSON to extract and open; they are not themselves import files.

## Verification

```sh
npm run format:check
npm run typecheck
npm run lint
npm test
npm run build
```

`npm run check` runs type checking, lint, unit tests, and the production build. Tests cover parametric evaluation, transforms, periodicity, adaptive polygon sampling, invalid graph edits, independent copies and clone cycles, project validation and migrations, editor history, finite STL output, unions, mold piece counts, SVG sheet profiles, and the original slanted-foot regression fixture.

For visual changes, compare equivalent project documents and camera settings in the original and new app. Check desktop and mobile layouts, add/argument/casting dialogs, tree visibility, numeric edits with undo, solid/wireframe, and exports. The two apps may initially show different saved projects and camera positions; that is not a geometry comparison.

Mold generation and unions retain the original sampled-mesh constraints. Not every arbitrary self-intersecting or undercut surface can produce a valid radial mold; the engine reports geometry errors. Expensive fabrication currently runs synchronously in the browser. Physical manufacturing tolerances remain part of the design, rather than being inferred from a viewport preview.

Changes are recorded in focused commits authored by `Codex <codex@openai.com>`. Existing history is not rewritten or reconstructed.
