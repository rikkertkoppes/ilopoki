import type { Triangles, Vector } from '../types';
import { flip, planar } from './moldMesh';

export interface BoreHole {
    center: Vector;
    r: number;
    ring: Vector[];
}

const up = [0, 0, 1],
    radius = 3,
    segments = 48;

const distance = (p: Vector, a: Vector, b: Vector) => {
    const x = b[0] - a[0],
        y = b[1] - a[1];
    const t = Math.max(
        0,
        Math.min(
            1,
            ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1),
        ),
    );
    return Math.hypot(p[0] - a[0] - t * x, p[1] - a[1] - t * y);
};

function inside(p: Vector, loop: Vector[]) {
    let odd = false;
    for (let i = 0; i < loop.length; i++) {
        const a = loop[i],
            b = loop[(i + 1) % loop.length];
        if (
            a[1] > p[1] !== b[1] > p[1] &&
            p[0] < a[0] + ((p[1] - a[1]) * (b[0] - a[0])) / (b[1] - a[1])
        )
            odd = !odd;
        if (distance(p, a, b) < radius + 0.65) return false;
    }
    return odd;
}

// Join both circles along their shared diameter, giving two simple polygons.
export function boredFace(loop: Vector[], holes: BoreHole[]) {
    const [a, b, ...rest] = loop,
        first = [],
        second = [];
    for (const { ring } of holes) {
        first.push(...ring.slice(0, segments / 2 + 1).reverse());
        second.push(...ring.slice(segments / 2), ring[0]);
    }
    return [
        ...planar([a, b, ...second.reverse()], up),
        ...planar([a, ...first, b, ...rest], up),
    ];
}

export function socketPositions(
    axis: Vector,
    arc: Vector[],
    receiver: Vector[],
    depth: number,
    sign: number,
    skin: Triangles,
) {
    const loop = [axis, ...arc],
        b = receiver[1],
        length = Math.hypot(b[0] - axis[0], b[1] - axis[1]);
    const x = (b[0] - axis[0]) / length,
        y = (b[1] - axis[1]) / length;

    const point = (s: number, h: number) => [
        axis[0] + s * x - h * y,
        axis[1] + s * y + h * x,
        axis[2],
    ];

    // Clip the skin to the depth of the socket, then exclude any center close
    // to its XY projection, including overhangs between sampled profile rings.
    const limit = axis[2] - sign * depth,
        patches = [];
    for (const tri of skin) {
        const polygon = [];
        for (let i = 0; i < 3; i++) {
            const a = tri[i],
                b = tri[(i + 1) % 3],
                u = sign * (a[2] - limit),
                v = sign * (b[2] - limit);
            if (u >= 0) polygon.push(a);
            if (u * v < 0)
                polygon.push(a.map((n, j) => n + ((b[j] - n) * u) / (u - v)));
        }
        if (polygon.length) patches.push(polygon);
    }
    const viable = [];
    for (let s = 3.05; s < length; s += 0.5) {
        const p = point(s, 4.25);
        if (
            inside(p, loop) &&
            inside(p, receiver) &&
            patches.every((poly) =>
                poly.every(
                    (q, i) =>
                        distance(p, q, poly[(i + 1) % poly.length]) >=
                        radius + 0.65,
                ),
            )
        )
            viable.push(s);
    }
    if (!viable.length || viable[viable.length - 1] - viable[0] < 7)
        throw Error(
            'This liner end has too little material for two 6 mm dowels. Use fewer radial pieces or enlarge the end profile.',
        );
    return [viable[0], viable[viable.length - 1]].map((s) => ({
        center: point(s, 4.25),
        r: radius,
        ring: Array.from({ length: segments }, (_, i) => {
            const t = (2 * Math.PI * i) / segments;
            return point(s + radius * Math.cos(t), 4.25 + radius * Math.sin(t));
        }),
    }));
}

export function linerSockets(
    axis: Vector,
    arc: Vector[],
    receiver: Vector[],
    depth: number,
    sign: number,
    skin: Triangles,
) {
    const holes = socketPositions(axis, arc, receiver, depth, sign, skin);
    const faces = boredFace([axis, ...arc], holes);
    for (const { ring, center } of holes) {
        const back = ring.map(([x, y, z]) => [x, y, z - sign * depth]),
            c = [center[0], center[1], center[2] - sign * depth];
        for (let i = 0; i < segments; i++) {
            const j = (i + 1) % segments;
            faces.push(
                [ring[i], ring[j], back[j]],
                [ring[i], back[j], back[i]],
                [c, back[i], back[j]],
            );
        }
    }
    return { holes, faces: sign > 0 ? faces : flip(faces) };
}
