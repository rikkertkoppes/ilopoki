import { expect, it } from 'vitest';

import { applyCommand } from './commands';
import { compile } from './compile';
import { createNode, emptyProject } from './nodes';
import { readProject, serializeProject } from './project';
import { createSceneEngine, ready } from './scene';

it('maps scalar graphs to scaled basis vectors without wrapping the endpoint', () => {
    const n = createNode('planar', 1, {
        children: [createNode('triangular', 2)],
        planeU: [0, 0, 100],
        planeV: [10, 0, 0],
        offset: 3,
    });
    const f = compile(n);
    expect(f(0.25)).toEqual([40, 0, 25]);
    expect(f(1)).toEqual([30, 0, 100]);
    expect(
        compile(
            readProject(serializeProject({ ...emptyProject(), roots: [n] }))
                .roots[0],
        )(0.25),
    ).toEqual(f(0.25));
});

it.each(['xy', 'yx', 'xz', 'zx', 'yz', 'zy'])(
    'supports the %s plane for polar and planar',
    (pair) => {
        const planeU = [...'xyz'].map((a) => Number(a === pair[0]));
        const planeV = [...'xyz'].map((a) => Number(a === pair[1]));
        const child = createNode('const', 2, { value: 2 });
        const graph = compile(
            createNode('planar', 1, { planeU, planeV, children: [child] }),
        );
        expect(graph(1)).toEqual(planeU.map((v, i) => v + 2 * planeV[i]));
        const radial = compile(
            createNode('polar', 1, { planeU, planeV, children: [child] }),
        );
        (radial(0.25) as number[]).forEach((v, i) =>
            expect(v).toBeCloseTo(2 * planeV[i]),
        );
    },
);

it('fills profile first, persists its slot, then builds a lathe and preserves profile when section is removed', () => {
    let state = emptyProject();
    state.roots = [
        createNode('lathe', 1),
        createNode('circle', 2),
        createNode('planar', 3, { children: [createNode('triangular', 4)] }),
    ];
    state = applyCommand(state, {
        type: 'attach',
        source: 3,
        target: 1,
        index: 1,
    });
    state = readProject(serializeProject(state));
    expect(state.roots[0].profileOnly).toBe(true);
    expect(ready(state.roots[0])).toBe(false);
    state = applyCommand(state, {
        type: 'attach',
        source: 2,
        target: 1,
        index: 0,
    });
    expect(state.roots[0].children.map((n) => n.id)).toEqual([2, 3]);
    expect(ready(state.roots[0])).toBe(true);
    state = applyCommand(state, { type: 'remove', id: 2 });
    expect(state.roots[0].profileOnly).toBe(true);
    expect(state.roots[0].children[0].id).toBe(3);
});

it('rejects scalars as direct lathe arguments and accepts a planar wrapper', () => {
    let state = emptyProject();
    state.roots = [createNode('lathe', 1), createNode('triangular', 2)];
    expect(() =>
        applyCommand(state, { type: 'attach', source: 2, target: 1, index: 1 }),
    ).toThrow('two curves');
    state.selection = [2];
    state = applyCommand(state, { type: 'add', kind: 'planar' });
    state = applyCommand(state, {
        type: 'attach',
        source: 3,
        target: 1,
        index: 1,
    });
    expect(state.roots[0].children[0].type).toBe('planar');
});

it('samples both endpoints of an open planar curve', () => {
    const state = emptyProject();
    state.roots = [
        createNode('planar', 1, {
            children: [createNode('const', 2, { value: 2 })],
        }),
    ];
    const scene = createSceneEngine().build(state);
    expect(scene.curves[0].points[0]).toEqual([0, 2, 0]);
    expect(scene.curves[0].points.at(-1)).toEqual([1, 2, 0]);
});

it('closes the lathe top at v = 1 without closing the bottom', () => {
    const state = emptyProject();
    state.roots = [
        createNode('lathe', 1, {
            children: [
                createNode('circle', 2, { radius: 1 }),
                createNode('planar', 3, {
                    planeU: [0, 0, 100],
                    planeV: [1, 0, 0],
                    children: [createNode('const', 4, { value: 30 })],
                }),
            ],
        }),
    ];
    const engine = createSceneEngine();
    expect(
        engine.build(state).meshes.flatMap((m) => m.triangles ?? []),
    ).toHaveLength(0);
    const closed = applyCommand(state, {
        type: 'update',
        id: 1,
        patch: { closeTop: true },
    });
    const triangles = engine
        .build(readProject(serializeProject(closed)))
        .meshes.flatMap((m) => m.triangles ?? []);
    expect(triangles.length).toBeGreaterThan(0);
    expect(triangles.flat().every((p) => Math.abs(p[2] - 100) < 1e-8)).toBe(
        true,
    );
});
