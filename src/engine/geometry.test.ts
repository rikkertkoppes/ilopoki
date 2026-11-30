import { describe, expect, it } from 'vitest';

import { cloneGraph } from './clones';
import { applyCommand } from './commands';
import { compile } from './compile';
import { moldFiles } from './kernels/kitExport';
import { generateMolds } from './kernels/molds';
import { angularSamples, surfaceRows } from './kernels/sampling';
import { binarySTL } from './kernels/stl';
import { shadedGeometry } from './kernels/surfaceShading';
import { createNode, exampleProject } from './nodes';
import { combine } from './operations/arithmetic';
import { place } from './operations/transform';
import { readProject, serializeProject } from './project';
import { createSceneEngine } from './scene';
import type { Vector } from './types';

describe('parametric operations', () => {
    it('rotates before translating and applies inherited transforms in order', () => {
        const point = place([1, 0, 0], {
            r: [0, 0, 90],
            t: [2, 0, 0],
            basis: [{ r: [0, 0, 0], t: [0, 0, 3] }],
        });
        expect(point[0]).toBeCloseTo(2);
        expect(point[1]).toBeCloseTo(1);
        expect(point[2]).toBe(3);
    });
    it.each(['circle', 'ellipse', 'polygon', 'polar'] as const)(
        '%s is periodic',
        (type) => {
            const n = createNode(type, 1, {
                children:
                    type === 'polar'
                        ? [createNode('const', 2, { value: 30 })]
                        : [],
            });
            const f = compile(n);
            expect(f(0)).toEqual(f(1));
        },
    );
    it('polygon bulge preserves corners and changes the edge midpoint', () => {
        const flat = createNode('polygon', 1, { n: 4, radius: 10 });
        const bulged = { ...flat, bulge: 1 };
        expect(compile(flat)(0)).toEqual(compile(bulged)(0));
        const a = compile(flat)(0.125) as Vector,
            b = compile(bulged)(0.125) as Vector;
        expect(Math.hypot(...b)).toBeGreaterThan(Math.hypot(...a));
    });
    it('evaluates sine and triangle waves', () => {
        expect(
            compile(createNode('sine', 1, { amplitude: 3 }))(0.25),
        ).toBeCloseTo(3);
        expect(
            compile(createNode('triangular', 1, { amplitude: 3 }))(0.25),
        ).toBeCloseTo(3);
    });
    it('interpolates loft endpoints and linear midpoints', () => {
        const node = createNode('loft', 1, {
            interpolate: 'linear',
            children: [
                createNode('circle', 2, { radius: 10 }),
                createNode('circle', 3, { radius: 20, t: [0, 0, 100] }),
            ],
        });
        expect(compile(node)(0, 0.5)).toEqual([15, 0, 50]);
        expect(compile(node)(0, 1)).toEqual([20, 0, 100]);
    });
    it('evaluates lathe section multiplied by axial profile', () => {
        const node = createNode('lathe', 1, {
            referenceRadius: 10,
            children: [
                createNode('circle', 2, { radius: 10 }),
                createNode('circle', 3, {
                    radius: 20,
                    r: [90, 0, 0],
                    t: [0, 0, 50],
                }),
            ],
        });
        expect(compile(node)(0, 0)).toEqual([20, 0, 50]);
    });
    it('lifts ordered subtraction across tuples', () => {
        expect(
            combine('difference', [
                [8, 9],
                [2, 3],
                [1, 2],
            ]),
        ).toEqual([5, 4]);
        expect(() => combine('sum', [[1, 2], [1]])).toThrow();
        expect(() => combine('sum', [1, [2]])).toThrow();
    });
});
describe('graph edits and persistence', () => {
    it('edits immutably', () => {
        const p = exampleProject(),
            next = applyCommand(p, {
                type: 'update',
                id: 4,
                patch: { radius: 80 },
            });
        expect(p.roots[0].children[2].radius).toBe(54);
        expect(next.roots[0].children[2].radius).toBe(80);
    });
    it('rejects invalid dimensions and incompatible input shapes', () => {
        const p = exampleProject();
        expect(() =>
            applyCommand(p, { type: 'update', id: 4, patch: { radius: -1 } }),
        ).toThrow();
        expect(() =>
            applyCommand(p, { type: 'attach', source: 1, target: 4 }),
        ).toThrow();
    });
    it('unwraps a transformed parent without moving the children', () => {
        const p = exampleProject();
        p.roots[0].t = [0, 0, 50];
        const next = applyCommand(p, { type: 'remove', id: 1 });
        expect((compile(next.roots[0])(0) as Vector)[2]).toBe(50);
    });
    it('duplicates subtrees with distinct IDs', () => {
        const p = exampleProject();
        p.selection = [1, 4];
        const next = applyCommand(p, { type: 'duplicate' });
        expect(next.roots).toHaveLength(2);
        expect(next.roots[1].children).toHaveLength(6);
        expect(next.roots[1].id).not.toBe(1);
    });
    it('resolves linked clones and rejects cycles', () => {
        const p = exampleProject();
        p.selection = [1];
        const next = applyCommand(p, { type: 'add', kind: 'clone' }),
            clone = next.roots[1];
        expect(cloneGraph(next.roots).resolve(clone)?.children).toHaveLength(6);
        expect(() =>
            applyCommand(next, {
                type: 'update',
                id: clone.id,
                patch: { referenceId: clone.id },
            }),
        ).toThrow(/cycle/);
    });
    it('round-trips project settings and rejects duplicate IDs before installation', () => {
        const p = exampleProject();
        expect(readProject(serializeProject(p))).toEqual(p);
        const raw = JSON.parse(serializeProject(p));
        raw.roots.push(raw.roots[0]);
        expect(() => readProject(JSON.stringify(raw))).toThrow(/Duplicate/);
    });
    it('migrates legacy wave offsets without changing scalar output', () => {
        const p = exampleProject();
        p.roots = [createNode('sine', 20, { offset: 4, amplitude: 2 })];
        const restored = readProject(serializeProject(p));
        expect(compile(restored.roots[0])(0.25)).toBeCloseTo(6);
    });
    it('rejects cyclic clones and nonfinite parameters in imports', () => {
        const p = exampleProject();
        p.roots = [createNode('clone', 1, { referenceId: 1 })];
        expect(() => readProject(serializeProject(p))).toThrow(/cyclic/);
        p.roots = [createNode('circle', 1, { radius: NaN })];
        expect(() => readProject(serializeProject(p))).toThrow();
    });
});
describe('sampling and fabrication', () => {
    it('rejects scalar values where surface sampling requires vectors', () => {
        expect(() => surfaceRows(createNode('const', 1), [0, 0.5])).toThrow(
            'Expected a vector-valued geometry.',
        );
    });
    it('handles absent mesh data explicitly', () => {
        expect(binarySTL([{}])).toBeNull();
        expect(() => shadedGeometry(undefined, undefined)).toThrow(
            'Mesh geometry is missing.',
        );
    });
    it('samples finite geometry and writes a valid binary STL header', () => {
        const scene = createSceneEngine().build(exampleProject());
        expect(scene.errors).toEqual([]);
        const data = binarySTL(scene.objects.get(1)!)!;
        const count = new DataView(data).getUint32(80, true);
        expect(count).toBeGreaterThan(0);
        expect(data.byteLength).toBe(84 + 50 * count);
    });
    it('keeps polygon corners in adaptive samples', () => {
        const node = createNode('polygon', 1, { n: 7, phase: 0.1 });
        const samples = angularSamples(node);
        for (let i = 0; i < 7; i++) {
            const u = (i / 7 - 0.1 + 1) % 1;
            expect(samples.some((v) => Math.abs(v - u) < 1e-12)).toBe(true);
        }
    });
    it('creates reservoir, liner, registration holes and filled SVG sheet exports', () => {
        const node = exampleProject().roots[0];
        const kit = generateMolds(surfaceRows(node, angularSamples(node)), {
            count: 2,
        });
        expect(kit.parts).toHaveLength(3);
        expect(kit.forms.some((p) => p.name === 'side-01-reservoir')).toBe(
            true,
        );
        expect(kit.forms.some((p) => p.name === 'side-01-liner')).toBe(true);
        const files = moldFiles(kit, true);
        const svgs = files.filter(([name]) => name.endsWith('.svg'));
        expect(svgs.length).toBeGreaterThan(10);
        for (const [, bytes] of svgs) {
            const svg = new TextDecoder().decode(bytes);
            expect(svg.match(/<path /g)).toHaveLength(1);
            expect(svg).toContain('fill-rule="evenodd"');
            expect(svg).toContain('mm');
        }
        kit.forms = [
            {
                name: 'empty',
                triangles: [],
                direction: [0, 0, 1],
                release: [0, 0, 1],
            },
        ];
        expect(() => moldFiles(kit, true)).toThrow(
            'contains no printable triangles',
        );
    }, 30000);
});
