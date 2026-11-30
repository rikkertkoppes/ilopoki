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
