import type { FabricationPart, MeshData, Triangles, Vector } from '../types';
import { cross, dot, sub } from './ceramic';
import type { BoreHole } from './linerKeys';
import { boundary, slab } from './moldMesh';

export const formColor = [0.31, 0.59, 0.65];
const formFill =
    '#' +
    formColor
        .map((v) =>
            Math.round(255 * v)
                .toString(16)
                .padStart(2, '0'),
        )
        .join('');

// The extrusion direction becomes +Z in the fabrication files, and remains
// in assembly coordinates in the viewport.
export function sheet(
    name: string,
    face: Triangles,
    normal: Vector,
    thickness: number,
    direction: Vector,
    release: Vector = normal,
    holes: Pick<BoreHole, 'center' | 'r'>[] = [],
): FabricationPart {
    const back = (p: Vector) => p.map((v, i) => v + thickness * normal[i]);

    const triangles = slab(face, back),
        origin = face[0][0];
    const x = normal[2] ? [1, 0, 0] : [-normal[1], normal[0], 0],
        y = cross(normal, x);

    const flatten = (p: Vector) => {
        const v = sub(p, origin);
        return [dot(v, x), dot(v, y), dot(v, normal)];
    };

    const key = (p: Vector) => p.map((v) => Math.round(v * 1e8)).join(',');

    const edges = new Map(boundary(face).map(([a, b]) => [key(a), [a, b]])),
        loops = [];
    while (edges.size) {
        const first = edges.keys().next().value!,
            loop = [];
        let next = first;
        do {
            const edge = edges.get(next);
            if (!edge) throw Error('A sheet contour is open.');
            edges.delete(next);
            loop.push(flatten(edge[0]));
            next = key(edge[1]);
        } while (next !== first);
        loops.push(loop);
    }
    const min = [Infinity, Infinity],
        max = [-Infinity, -Infinity];
    for (const loop of loops)
        for (const p of loop)
            for (let i = 0; i < 2; i++) {
                min[i] = Math.min(min[i], p[i]);
                max[i] = Math.max(max[i], p[i]);
            }

    const round = (v: number) => Number(v.toFixed(6));

    const circles = holes.map(({ center, r }) => ({ p: flatten(center), r }));
    const outlines = loops.filter(
        (loop) =>
            !circles.some(({ p, r }) =>
                loop.every(
                    (q) =>
                        Math.abs(Math.hypot(q[0] - p[0], q[1] - p[1]) - r) <
                        1e-7,
                ),
            ),
    );
    const paths = outlines.map(
        (loop) =>
            loop
                .map(
                    (p, i) =>
                        (i ? 'L' : 'M') +
                        round(p[0] - min[0]) +
                        ' ' +
                        round(max[1] - p[1]),
                )
                .join(' ') + ' Z',
    );
    for (const { p, r } of circles) {
        const cx = p[0] - min[0],
            y = round(max[1] - p[1]),
            left = round(cx - r),
            right = round(cx + r);
        const arc = 'A' + round(r) + ' ' + round(r) + ' 0 0 1 ';
        paths.push(
            'M' +
                left +
                ' ' +
                y +
                ' ' +
                arc +
                right +
                ' ' +
                y +
                ' ' +
                arc +
                left +
                ' ' +
                y +
                ' Z',
        );
    }
    const w = round(max[0] - min[0]),
        h = round(max[1] - min[1]);
    const svg =
        '<svg xmlns="http://www.w3.org/2000/svg" width="' +
        w +
        'mm" height="' +
        h +
        'mm" viewBox="0 0 ' +
        w +
        ' ' +
        h +
        '"><path fill="' +
        formFill +
        '" fill-rule="evenodd" d="' +
        paths.join(' ') +
        '"/></svg>';
    return {
        name,
        triangles,
        direction,
        release,
        svg,
        get printTriangles() {
            return triangles.map((tri) =>
                tri.map((p) => {
                    const [a, b, c] = flatten(p);
                    return [a - min[0], b - min[1], Math.max(0, c)];
                }),
            );
        },
    };
}

export const fabricationMesh = (p: FabricationPart): MeshData =>
    'printTriangles' in p ? { triangles: p.printTriangles } : p;
