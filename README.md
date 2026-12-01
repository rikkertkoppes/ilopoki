# ilo poki

A parametric vase and slip-casting workshop, rebuilt as a Next.js App Router application with React, strict TypeScript, and CSS Modules. It runs locally and can be deployed directly to Vercel. Designing, rendering, project storage, and exports happen in the browser; no account, database, API keys, or backend service is required.

## Run and deploy

Use Node.js 22 or newer and npm.

```sh
npm ci
npm run dev
```

Open <http://localhost:3000>. For a production build, run `npm run build`, then `npm start`.

Import `rikkertkoppes/ilopoki` into Vercel, choose **Next.js**, and leave the install/build/output defaults. Use the repository root (`.`) as the Root Directory. No environment variables are needed. In **Project Settings → Environments → Production → Branch Tracking**, set the branch to **`production`**. Vercel deploys pushes to that branch to production; `master` and feature branches receive preview deployments. This Vercel setting must be configured in the dashboard; creating the Git branch does not configure it. See [Vercel Git deployments](https://vercel.com/docs/git).

## Releases

Develop and merge changes on `master`. Keep `production` as a release pointer: do not commit directly to it, merge preview branches into it, or force-push it. Each release has the same commit on `master`, `production`, and its `vX.Y.Z` tag, so the version bump stays in the development history. The GitHub default branch remains `master`.

From a clean `master` checkout with dependencies installed and permission to push both branches and tags:

```sh
npm run release              # patch: 0.1.1 → 0.1.2
npm run release -- minor     # feature release: 0.1.1 → 0.2.0
npm run release -- major     # breaking release: 0.1.1 → 1.0.0
```

The command:

1. Requires `master` and a clean working tree, including untracked files.
2. Fetches origin and tags, then verifies that both remote branches can fast-forward to the local commit. Merge any remote changes into `master` first.
3. Runs Prettier validation, type checking, lint, unit tests, and a production build. A failed check prevents versioning and pushing.
4. Uses [`npm version`](https://docs.npmjs.com/cli/v11/commands/npm-version/) to update `package.json` and `package-lock.json`, create `chore(release): X.Y.Z`, and create the annotated `vX.Y.Z` tag. The commit uses the releaser's Git identity.
5. Pushes `master`, `production`, and that specific tag in one atomic Git push, with no force push. The production branch is created on the first release. GitHub either accepts all three references or none.

The script stays on `master` and updates the remote production branch without checking it out. If you have a local `production` checkout, fast-forward it from `origin/production` when needed. Routine `git push origin master` does not bump the version or release to production.

Use `npm run release`, not `npm publish`: this app remains `private`, and nothing is uploaded to the npm registry. Direct `npm version` only creates a local version commit/tag; it does not deploy. Version numbers describe application releases, independently of the saved-project JSON format version.

If a push fails after versioning, retain the release commit and tag and retry:

```sh
npm run release:push
```

This reruns validation and pushes the existing release without another bump. It requires the tag for the package version to point to HEAD. If someone advanced a remote branch meanwhile, integrate their work and prepare a new release; do not move or overwrite an existing release tag. If versioning itself fails, inspect `git status` and local tags before retrying; the script never resets files or deletes commits automatically.

GitHub Actions also checks every push and pull request. Vercel deployments triggered by GitHub run independently of that workflow: a successful push is not proof of a successful deployment. Review Vercel's deployment status before announcing a release. For an urgent rollback, promote a previously successful deployment in Vercel; then revert the offending change on `master` and release a new patch to bring Git and production back into agreement. Do not rewind the production branch.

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

The numerical fabrication kernels and rendering implementation use strict TypeScript, with types defined alongside the implementations and shared mesh types in `src/engine/types.ts`. The original numerical algorithms are preserved and covered by geometry and fabrication regression tests. No separate kernel declaration files or JavaScript implementation boundaries are needed.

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

## Landing page and getting started

The public introduction lives at `/`; the editor lives at `/app`. Both routes share the same origin, so existing locally saved projects remain available after the move. The landing page is server-rendered and keeps the editor and geometry code out of its component tree.

The loft guide starts with the built-in six-circle vase. The lathe guide combines a 30 mm circle with an ellipse (radii 15 and 45 mm), rotated 90° around X and translated 45 mm along X and Z, with a 30 mm reference radius. This produces a closed ring surface. Both guides include actual editor screenshots in `public/screenshots`; update these captures when the corresponding UI changes.

The page credits AI generation, states that the app is free to use, and links to Rikkert’s Buy Me a Coffee page for optional support.

### Preview on a phone

Connect the phone to the same network as the development machine. Add its LAN hostnames or IP addresses to the ignored `.env.local` file, for example `DEV_ALLOWED_ORIGINS=192.168.2.40,192.168.2.5`, and restart `npm run dev`. Open `http://<machine-ip>:3000/app` on the phone. Use hostnames only in this setting, without protocols or ports; update it if DHCP changes the address. Next.js checks the origin of development assets: without this allowlist the HTML can load while JavaScript receives HTTP 403, leaving an empty, inactive editor. This setting only affects the development server.

The getting-started page also covers plaster mold generation and casting forms, with separate screenshots of the generated assemblies and instructions for visibility, explode controls, and exports. Its final section explains the Toki Pona words `ilo` (tool) and `poki` (container/vessel), interpreting the app name as “a tool for vessels”; the word meanings link to the published dictionary.

### Scalar profiles and planes

Planar turns a scalar function into a curve: `p(u) = u × planeU + (f(u) + offset) × planeV` for `0 ≤ u ≤ 1`. Polar uses the same basis for `r(u) × (cos(2πu) × planeU + sin(2πu) × planeV)`, including its existing phase and radius offset. Both default to XY; XY, YX, XZ, ZX, YZ and ZY presets set the two vectors. Custom vectors retain their lengths, allowing scaling and oblique planes. Translation and rotation apply afterwards. Zero or parallel vectors produce a degenerate curve rather than a plane.

For a triangular lathe profile, add Triangular, select it, then add Planar. Choose ZX, set vector 1 to `(0, 0, 120)` for a 120 mm height, and use Offset to keep the radius positive. Put a Circle in Lathe's **Section (u)** slot and Planar in **Profile (v)**. The actual radius is multiplied by the section radius divided by Lathe's reference radius. Both slots accept drag-and-drop or clicking to choose a compatible curve; either can be filled first. Scalars must first be wrapped in Planar or Polar.

### Moving functions and union molds

Drag a child onto **Move to root · drop here**, or drop it before/after an existing root function. You can also select children and click Move to root. The engine preserves inherited transforms and leaves fixed argument slots available on Lathe, Union, Polar and Planar; variadic functions simply lose that child. Undo restores the previous tree.

Union is available as a mold source. Its triangle mesh is sampled into radial cross-sections (128 angular samples, mesh height breakpoints plus regular height samples), then passed through the cavity and form generator. This approximation requires one exterior intersection in every sampled radial direction at each height. Disconnected sections, separate openings and hollow operands cannot yet be represented without bridging gaps.

Release validation is separate: for every candidate radial sector, rays starting on its cavity and pointing along its outward bisector must not meet another model surface ahead. Projected triangle overlaps check continuous coverage, including narrow blockers that vertex or centroid samples could miss. Back-facing surfaces also fail; coincident contacts, shared edges and tangencies are tolerated numerically. Unions are checked against their original triangle mesh. This validates the discretized model, not manufacturing tolerances.

The supplied angled-spout example passes a two-piece ZX split with pulls in ±Y. Its multiple contours still exceed the cavity mesher's capabilities; the app reports that distinction instead of calling it an undercut. Regression tests cover both results.
