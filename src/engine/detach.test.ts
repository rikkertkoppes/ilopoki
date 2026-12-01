import { expect, it } from 'vitest';

import { applyCommand } from './commands';
import { compile } from './compile';
import { createNode, emptyProject } from './nodes';
import { ready } from './scene';

it('moves a lathe section to the root and leaves the profile slot in place', () => {
    const state = emptyProject();
    state.roots = [
        createNode('lathe', 1, {
            children: [createNode('circle', 2), createNode('circle', 3)],
        }),
    ];
    const next = applyCommand(state, { type: 'detach', id: 2 });
    expect(next.roots.map((n) => n.id)).toEqual([1, 2]);
    expect(next.roots[0].profileOnly).toBe(true);
    expect(next.roots[0].children.map((n) => n.id)).toEqual([3]);
    expect(ready(next.roots[0])).toBe(false);
    expect(state.roots).toHaveLength(1);
});

it.each(['polar', 'planar', 'union', 'loft'] as const)(
    'leaves %s in place when its child becomes a root',
    (type) => {
        const state = emptyProject();
        state.roots = [
            createNode(type, 1, {
                children: [
                    createNode(
                        type === 'union'
                            ? 'loft'
                            : type === 'loft'
                              ? 'circle'
                              : 'triangular',
                        2,
                    ),
                ],
            }),
        ];
        const next = applyCommand(state, { type: 'detach', id: 2 });
        expect(next.roots[0].children).toEqual([]);
        expect(next.roots[1].id).toBe(2);
    },
);

it('supports dragging onto a root sibling and preserves inherited transforms', () => {
    const state = emptyProject();
    state.roots = [
        createNode('loft', 1, {
            t: [10, 20, 30],
            children: [createNode('circle', 2)],
        }),
        createNode('circle', 3),
    ];
    const next = applyCommand(state, {
        type: 'reorder',
        source: 2,
        target: 3,
        after: false,
    });
    expect(next.roots.map((n) => n.id)).toEqual([1, 2, 3]);
    expect(compile(next.roots[1])(0)).toEqual([40, 20, 30]);
    const again = applyCommand(next, { type: 'detach', id: 2 });
    expect(again.roots).toEqual(next.roots);
});

it('moves multiple siblings in a single undoable command', () => {
    const state = emptyProject();
    state.roots = [
        createNode('loft', 1, {
            children: [createNode('circle', 2), createNode('circle', 3)],
        }),
    ];
    const next = applyCommand(state, { type: 'detach', id: [2, 3] });
    expect(next.roots.map((n) => n.id)).toEqual([1, 2, 3]);
    expect(next.roots[0].children).toEqual([]);
});
