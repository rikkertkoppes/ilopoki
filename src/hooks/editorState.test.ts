import { describe, expect, it } from 'vitest';

import { editorReducer, initialEditor } from './editorState';

describe('editor history', () => {
    it('coalesces a scrub into one undo step and restores redo', () => {
        const initial = initialEditor();
        let state = editorReducer(initial, { type: 'beginEdit' });
        for (const radius of [60, 70, 80])
            state = editorReducer(state, {
                type: 'command',
                command: { type: 'update', id: 4, patch: { radius } },
            });
        expect(state.past).toHaveLength(0);
        state = editorReducer(state, { type: 'endEdit' });
        expect(state.past).toHaveLength(1);
        const undo = editorReducer(state, { type: 'undo' });
        expect(undo.project).toEqual(initial.project);
        expect(editorReducer(undo, { type: 'redo' }).project).toEqual(
            state.project,
        );
    });

    it('keeps selection and camera gestures out of undo history', () => {
        const initial = initialEditor();
        let state = editorReducer(initial, { type: 'select', id: 4 });
        state = editorReducer(state, {
            type: 'viewport',
            viewport: { ...initial.project.viewport, zoom: 2 },
        });
        expect(state.past).toHaveLength(0);
    });

    it('preserves the current project on a rejected edit and clears redo after branching', () => {
        const initial = initialEditor();
        const rejected = editorReducer(initial, {
            type: 'command',
            command: { type: 'update', id: 4, patch: { radius: -1 } },
        });
        expect(rejected.project).toBe(initial.project);
        expect(rejected.message).not.toBe('');
        const changed = editorReducer(initial, {
            type: 'command',
            command: { type: 'add', kind: 'circle' },
        });
        const undone = editorReducer(changed, { type: 'undo' });
        const branch = editorReducer(undone, {
            type: 'command',
            command: { type: 'add', kind: 'ellipse' },
        });
        expect(branch.future).toHaveLength(0);
    });
});
