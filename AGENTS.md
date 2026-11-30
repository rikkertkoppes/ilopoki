## Communication

Be concise.

- Do not narrate routine actions.
- Do not repeat the task or requirements.
- Do not explain obvious code changes unless asked.
- Do not paste large command, test, build, or lint output.
- Summarize successful checks instead.
- Keep final responses under ~150 words unless more detail is necessary.

Final response should contain only:

1. What changed
2. Checks/tests run and result
3. Remaining issue or decision, if any

## Code formatting

- use prettier
- use a newline between functions
- use 4 spaces for tabs
- organize imports:
    - first external imports, then a newline
    - then local @ imports, then a newline
    - then local imports, then a newline
    - finally css module imports

## Efficiency

Minimize token and tool usage.

- Inspect only files relevant to the task.
- Prefer targeted file reads and searches over repository-wide exploration.
- Ask for pointers to specific files rather than searching
- Do not reread unchanged files unnecessarily.
- Use paths and context provided in the task before searching elsewhere.
- Do not investigate unrelated code.
- Avoid unnecessary refactors, cleanup, formatting, or dependency changes.
- Run targeted tests first.
- Run full test/build suites only when justified by the change.
- Prefer quiet/concise command output where supported.
- Stop once the requested work and acceptance criteria are satisfied.

## Scope

- Change only what is necessary for the requested task.
- Preserve existing architecture and conventions unless the task explicitly requires changing them.
- Do not introduce abstractions for one-off use cases.
- Do not modify unrelated code.
- Do not upgrade dependencies unless explicitly requested or required.
- Do not change public APIs unnecessarily.

## TypeScript

- Preserve strict type safety.
- Avoid `any` unless there is no practical alternative.
- Prefer inferred types when they are clear.
- Do not duplicate types that already exist.
- Reuse existing domain types and utilities.
- Handle nullable and optional values explicitly.
- Avoid unnecessary type assertions.

## React

- Prefer existing project patterns and components.
- Keep components focused.
- Avoid unnecessary state.
- Derive values instead of storing duplicate state.
- Avoid `useEffect` when the value can be derived during render or handled by an event.
- Preserve component APIs unless changing them is part of the task.
- Do not introduce memoization without a concrete reason.
- Maintain accessibility for interactive UI.

## Styling

- Follow the existing styling system.
- Reuse existing tokens, utilities, and components.
- Do not introduce a new styling approach.
- Avoid unrelated visual changes.

## ilo poki architecture

- This is a Next.js App Router application. Use strict TypeScript for application code.
- Components live in `src/components/ComponentName/ComponentName.tsx`, with colocated `ComponentName.module.css`. Other file names use camelCase. Next.js reserved route filenames are exceptions.
- Use CSS Modules and shared CSS custom properties; do not add Tailwind or runtime CSS libraries.
- Components consume hooks. Hooks coordinate state and call the engine facade; neither layer implements geometry algorithms.
- Keep geometric operations, graph edits, sampling, shell construction, unions, and fabrication in `src/engine`, independent of React, browser globals, and storage.
- Preserve the original millimeter project format and legacy migrations. Validate imports before replacing state.
- Numerical fabrication and rendering kernels use strict TypeScript with types defined alongside their implementations. Reuse shared domain types; do not add separate declaration files, weaken checks, or use `any` to bypass type safety.
- Add meaningful unit tests for geometry invariants, graph operations, serialization, and regressions. Run typecheck, lint, tests and production build before delivery.
- Commit small coherent changes with descriptive messages as `Codex <codex@openai.com>`. Do not amend unrelated history or change the user's global Git identity.

## Formatting

- Use Prettier.
- Use a blank line between functions.
- Organize imports into groups separated by blank lines: external packages, local `@/` imports, relative local imports, then CSS Modules.

## Releases

- Develop on `master`; `production` tracks tagged releases for Vercel.
- Use `npm run release -- patch|minor|major` only when a release/push is authorized. It validates, versions, tags, and atomically pushes both branches and the release tag.
- Use `npm run release:push` to retry an existing tagged release without bumping again.
- Never force-push release branches, move release tags, or publish this private app to npm.
