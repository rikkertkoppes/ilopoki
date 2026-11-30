import type { Triangles, Vector } from '../types';
import type { BoreHole } from './linerKeys';
// The horizontal plates capture the wall fingers at right angles for every
// sector angle. All fabrication cuts are perpendicular to the sheet.
import { boredFace } from './linerKeys';
import { boundary, flip } from './moldMesh';
import { sheet } from './sheets';

const quad = (a: Vector, b: Vector, c: Vector, d: Vector) => [
    [a, b, c],
    [a, c, d],
];

const key = (p: Vector) => p.map((v) => Math.round(v * 1e8)).join(',');

const mix = (a: Vector, b: Vector, t: number) =>
    a.map((v, k) => v + (b[k] - v) * t);

export function prismJoints(
    vertices: Vector[],
    thickness: number,
    high: number,
) {
    const low = vertices[0][2],
        up = [0, 0, 1],
        down = [0, 0, -1];
    const edges = vertices.map((a, i) => {
        const b = vertices[(i + 1) % vertices.length],
            dx = b[0] - a[0],
            dy = b[1] - a[1],
            length = Math.hypot(dx, dy);
        const normal = [dy / length, -dx / length, 0];
        const bands =
            2 *
                Math.max(
                    1,
                    Math.min(24, Math.round(length / (8 * thickness))),
                ) +
            1;

        const point = (t: number, z: number, d: number = 0) => [
            a[0] + t * dx + d * normal[0],
            a[1] + t * dy + d * normal[1],
            z,
        ];

        return { a, b, dx, dy, length, normal, bands, point };
    });
    // Both walls end at their common inside corner. An extended finger reaches
    // the intersection of their outside planes. Alternate its owner by height.
    const reaches = edges.map((out, i) => {
        const prev = edges[(i + edges.length - 1) % edges.length];
        const cos =
            -(prev.dx * out.dx + prev.dy * out.dy) / (prev.length * out.length);
        if (cos < -1e-9) return 0;
        const sin =
            Math.abs(prev.dx * out.dy - prev.dy * out.dx) /
            (prev.length * out.length);
        return (thickness * (1 + Math.max(0, cos))) / sin;
    });
    const levels =
        2 *
            Math.max(
                1,
                Math.min(24, Math.round((high - low) / (8 * thickness))),
            ) +
        1;
    const heights = Array.from(
        { length: levels + 1 },
        (_, j) => low + ((high - low) * j) / levels,
    );
    heights[levels] = high;

    function wall(
        i: number,
        name: string,
        dir: Vector,
        openTop: boolean = false,
    ) {
        const { normal, bands, point, length } = edges[i],
            face = [];
        const left = reaches[i] / length,
            right = reaches[(i + 1) % edges.length] / length;
        for (let j = 0; j < bands; j++) {
            const band = (z: number, h: number) =>
                quad(
                    point(j / bands, z),
                    point(j / bands, h),
                    point((j + 1) / bands, h),
                    point((j + 1) / bands, z),
                );

            const joinLeft = j === 0 && left,
                joinRight = j === bands - 1 && right;
            if (joinLeft || joinRight) {
                const a = j / bands,
                    b = (j + 1) / bands;
                const loop = [
                    ...(joinLeft ? heights : [low, high]).map((z) =>
                        point(a, z),
                    ),
                    ...(joinRight ? heights : [low, high])
                        .map((z) => point(b, z))
                        .reverse(),
                ];
                const center = point((a + b) / 2, (low + high) / 2);
                loop.forEach((p, k) =>
                    face.push([center, p, loop[(k + 1) % loop.length]]),
                );
                for (let k = 0; k < levels; k++) {
                    if (joinLeft && k % 2 === 0)
                        face.push(
                            ...quad(
                                point(-left, heights[k]),
                                point(-left, heights[k + 1]),
                                point(0, heights[k + 1]),
                                point(0, heights[k]),
                            ),
                        );
                    if (joinRight && k % 2 === 1)
                        face.push(
                            ...quad(
                                point(1, heights[k]),
                                point(1, heights[k + 1]),
                                point(1 + right, heights[k + 1]),
                                point(1 + right, heights[k]),
                            ),
                        );
                }
            } else face.push(...band(low, high));
            if (j % 2) {
                face.push(...band(low - thickness, low));
                if (!openTop) face.push(...band(high, high + thickness));
            }
        }
        return sheet(name, face, normal, thickness, dir);
    }

    function plate(
        name: string,
        face: Triangles,
        z: number,
        isTop: boolean,
        dir: Vector,
        holes: Pick<BoreHole, 'center' | 'r'>[] = [],
    ) {
        // Existing floor triangulation carries the natch bores. Split only its
        // perimeter edges so the added strips share every boundary vertex.
        const cuts = new Map<string, Vector[]>(),
            apron = [];
        const border = boundary(face);
        for (const { a, dx, dy, length, bands, point } of edges) {
            const project = (p: number[]) =>
                ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (length * length);

            const on = (p: number[]) =>
                Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) <
                1e-7 * length;

            const marks = Array.from({ length: bands + 1 }, (_, j) => ({
                t: j / bands,
                p: point(j / bands, z),
            }));
            const breaks: { t: number; p: Vector; boundary?: boolean }[] = [
                ...marks,
            ];
            for (const [p, q] of border) {
                if (!on(p) || !on(q)) continue;
                const x = project(p),
                    y = project(q);
                if (Math.min(x, y) < -1e-8 || Math.max(x, y) > 1 + 1e-8)
                    continue;
                breaks.push(
                    { t: x, p, boundary: true },
                    { t: y, p: q, boundary: true },
                );
                const add = marks.filter(
                    ({ t }) =>
                        t > Math.min(x, y) + 1e-9 && t < Math.max(x, y) - 1e-9,
                );
                if (add.length)
                    cuts.set(
                        key(p) + '/' + key(q),
                        (x < y ? add : add.reverse()).map(({ p }) => p),
                    );
            }
            breaks.sort((a, b) => a.t - b.t);
            // Use the actual floor boundary vertices for the inner apron seam.
            // Reprojecting them can change rounding at a weld-grid boundary.
            const ts: { t: number; p: Vector; boundary?: boolean }[] = [];
            for (const station of breaks) {
                const last = ts[ts.length - 1];
                if (!last || station.t - last.t > 1e-9) ts.push(station);
                else if (station.boundary) ts[ts.length - 1] = station;
            }
            for (let i = 1; i < ts.length; i++) {
                const a = ts[i - 1],
                    b = ts[i],
                    l = a.t,
                    r = b.t,
                    finger = Math.floor(((l + r) * bands) / 2) % 2 === 1;

                const strip = (lo: number, hi: number) =>
                    quad(
                        point(l, z, hi),
                        point(r, z, hi),
                        lo ? point(r, z, lo) : b.p,
                        lo ? point(l, z, lo) : a.p,
                    );

                if (!finger) apron.push(...strip(0, thickness));
                apron.push(...strip(thickness, 2 * thickness));
            }
        }
        const split = [];
        for (const tri of face) {
            const loop = tri.flatMap((p, i) => [
                p,
                ...(cuts.get(key(p) + '/' + key(tri[(i + 1) % 3])) ?? []),
            ]);
            if (loop.length === 3) {
                split.push(tri);
                continue;
            }
            const c = tri[0].map(
                (_, i) => (tri[0][i] + tri[1][i] + tri[2][i]) / 3,
            );
            for (let i = 0; i < loop.length; i++)
                split.push([c, loop[i], loop[(i + 1) % loop.length]]);
        }
        const front = split.concat(apron);
        return sheet(
            name,
            isTop ? flip(front) : front,
            isTop ? up : down,
            thickness,
            dir,
            isTop ? up : down,
            holes,
        );
    }

    // Reserve a strip along the first radial wall for the two dowel holes.
    const rim = vertices.map(([x, y]) => [x, y, high]);

    const height = (p: number[]) =>
        -(
            (p[0] - rim[0][0]) * edges[0].normal[0] +
            (p[1] - rim[0][1]) * edges[0].normal[1]
        );

    const landing: Vector[] = [],
        outer: Vector[] = [];
    for (let i = 0; i < rim.length; i++) {
        const a = rim[i],
            b = rim[(i + 1) % rim.length],
            u = height(a) - 8.5,
            v = height(b) - 8.5;
        if (u <= 0) landing.push(a);
        if (u >= 0) outer.push(a);
        if (u * v < 0) {
            const cut = mix(a, b, u / (u - v));
            landing.push(cut);
            outer.push(cut);
        }
    }

    function frame(name: string, dir: Vector, holes: BoreHole[]) {
        const face = boredFace(landing, holes);
        if (outer.length < 3)
            throw Error('The prism is too narrow for an open dowel frame.');
        const center = outer[0].map(
            (_, k) => outer.reduce((s, p) => s + p[k], 0) / outer.length,
        );
        const span = Math.max(
            ...outer.map((p) => Math.hypot(p[0] - center[0], p[1] - center[1])),
        );
        const inner = outer.map((p) =>
            mix(p, center, Math.min(0.45, (3 * thickness) / span)),
        );
        outer.forEach((p, i) => {
            const j = (i + 1) % outer.length;
            face.push(...quad(p, outer[j], inner[j], inner[i]));
        });
        return plate(name, face, high, true, dir, holes);
    }

    return {
        wall,
        frame,
        landing,
        floor: (
            name: string,
            face: Triangles,
            dir: Vector,
            holes: Pick<BoreHole, 'center' | 'r'>[] = [],
        ) => plate(name, face, low, false, dir, holes),
    };
}
