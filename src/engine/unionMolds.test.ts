import { describe, expect, it } from 'vitest';

import reference from './fixtures/unionProject.json';
import { geometryKey } from './glaze';
import { meshSections } from './kernels/meshSections';
import { unionTriangles } from './kernels/union';
import { generateUnionMolds } from './kernels/unionMolds';
import { createNode, defaultMoldSettings, emptyProject } from './nodes';
import { readProject } from './project';
import { createSceneEngine } from './scene';

function cylinder(id: number, x: number) {
    return createNode('loft', id, {
        t: [x, 0, 0],
        children: [
            createNode('circle', id + 1, { radius: 20 }),
            createNode('circle', id + 2, { radius: 20, t: [0, 0, 60] }),
        ],
    });
}

describe('union molds', () => {
    it('generates molds for a connected union exterior', () => {
        const state = emptyProject();
        const source = createNode('union', 1, {
            children: [cylinder(2, -5), cylinder(5, 5)],
        });
        state.roots = [source];
        state.recipe = {
            sourceId: 1,
            source: geometryKey(source),
            settings: defaultMoldSettings,
        };
        const scene = createSceneEngine().build(state);
        expect(scene.errors).toEqual([]);
        expect(scene.kit?.parts.length).toBeGreaterThan(0);
        expect(scene.kit?.forms.length).toBeGreaterThan(0);
    });

    it('rejects disconnected unions rather than filling gaps', () => {
        const source = createNode('union', 1, {
            children: [cylinder(2, -35), cylinder(5, 35)],
        });
        expect(() => meshSections(unionTriangles(source))).toThrow(
            'one continuous exterior',
        );
    });

    it('distinguishes the supplied project meshing limit from release feasibility', () => {
        const state = readProject(JSON.stringify(reference));
        expect(() =>
            generateUnionMolds(unionTriangles(state.roots[0])),
        ).toThrow(
            'Pull-direction check passes for 2 pieces with a 0° split angle',
        );
        expect(() => meshSections(unionTriangles(state.roots[0]))).toThrow(
            'one continuous exterior',
        );
    });
});
