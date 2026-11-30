import { describe, expect, it } from 'vitest';

import { applyCommand } from './commands';
import slantedFoot from './fixtures/slantedFoot.json';
import { geometryKey } from './glaze';
import { generateMolds } from './kernels/molds.js';
import { angularSamples, surfaceRows } from './kernels/sampling.js';
import { binarySTL } from './kernels/stl.js';
import { createNode, defaultMoldSettings, exampleProject } from './nodes';
import { readProject, serializeProject } from './project';
import { createSceneEngine } from './scene';
import type { MeshData } from './types';

function assertFiniteStl(meshes: MeshData[]) {
    const buffer = binarySTL(meshes);
    expect(buffer).not.toBeNull();
    const data = new DataView(buffer!);
    const count = data.getUint32(80, true);
    expect(count).toBeGreaterThan(0);
    expect(data.byteLength).toBe(84 + count * 50);
    for (let triangle = 0; triangle < count; triangle++) {
        for (let coordinate = 0; coordinate < 12; coordinate++) {
            if (
                !Number.isFinite(
                    data.getFloat32(84 + triangle * 50 + coordinate * 4, true),
                )
            )
                throw Error('Nonfinite STL coordinate');
        }
    }
}

describe('fabrication regressions', () => {
    it.each([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])(
        'builds printable radial molds with %i pieces',
        (count) => {
            const node = exampleProject().roots[0];
            const kit = generateMolds(surfaceRows(node, angularSamples(node)), {
                count,
            });
            expect(kit.pieces).toBe(count);
            expect(kit.parts).toHaveLength(count + 1);
            expect(kit.sides).toBe(
                count <= 3 ? 6 : count < 6 ? count * 2 : count,
            );
            for (const part of [...kit.parts, ...kit.forms])
                assertFiniteStl([
                    { triangles: part.printTriangles ?? part.triangles },
                ]);
        },
        30000,
    );

    it('imports the original slanted-foot regression and creates its base forms', () => {
        const project = readProject(JSON.stringify(slantedFoot));
        const node = project.roots[0];
        const kit = generateMolds(surfaceRows(node, angularSamples(node)), {
            count: 2,
        });
        expect(kit.forms.some((p) => p.name.includes('pattern'))).toBe(true);
        expect(kit.forms.some((p) => p.name === 'base-floor-blank')).toBe(true);
        for (const part of kit.forms)
            assertFiniteStl([
                { triangles: part.printTriangles ?? part.triangles },
            ]);
    }, 30000);

    it('clones multiple objects with unique names and supports generated references after reload', () => {
        let project = exampleProject();
        project.selection = [2, 3];
        project = applyCommand(project, { type: 'add', kind: 'clone' });
        expect(new Set(project.roots.slice(1).map((n) => n.number)).size).toBe(
            2,
        );
        const source = project.roots[0];
        project.recipe = {
            sourceId: source.id,
            source: geometryKey(source),
            settings: { ...defaultMoldSettings, count: 2 },
        };
        project.selection = [-1];
        project = applyCommand(project, { type: 'add', kind: 'clone' });
        const restored = readProject(serializeProject(project));
        const scene = createSceneEngine().build(restored);
        expect(scene.errors).toEqual([]);
        expect(
            scene.meshes.some((mesh) => mesh.id === project.selection[0]),
        ).toBe(true);
        const edited = applyCommand(restored, {
            type: 'update',
            id: 2,
            patch: { radius: 25 },
        });
        expect(createSceneEngine().build(edited).kit).toBeNull();
    }, 30000);

    it('builds a finite union of overlapping capped lofts', () => {
        const project = exampleProject();
        const a = project.roots[0];
        a.closeBottom = true;
        a.closeTop = true;
        const b = structuredClone(a);
        b.id = 20;
        b.children.forEach((child, i) => {
            child.id = 21 + i;
        });
        b.t = [30, 0, 0];
        project.roots = [createNode('union', 30, { children: [a, b] })];
        const scene = createSceneEngine().build(project);
        expect(scene.errors).toEqual([]);
        assertFiniteStl(scene.objects.get(30)!);
    }, 30000);
});
