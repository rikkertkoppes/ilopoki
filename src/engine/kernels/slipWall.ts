// A thickness-t layer is the union of the radius-t neighborhoods of the
// exterior triangles. Each neighborhood has two flat faces, three cylindrical
// edge patches and three spherical corners. Keep only its cavity-facing skin.
import type { Rows, Triangles, Vector } from '../types';
import { cross, dot, sub, unit } from './ceramic';

type Patch = NonNullable<ReturnType<typeof patch>>;
type PatchTree = { lo: Vector; hi: Vector } & (
    | { items: Patch[]; left?: never; right?: never }
    | { items?: never; left: PatchTree; right: PatchTree }
);
interface Plane {
    n: Vector;
    k: number;
}
interface ContourHit {
    p: Vector;
    plane: Plane | null;
}
interface ContourPoint {
    u: number;
    p: Vector;
}

const TAU = 2 * Math.PI;

const along = (p: Vector, v: Vector, s: number) =>
    p.map((x, i) => x + s * v[i]);

function patch(a: Vector, b: Vector, c: Vector, t: number) {
    const n = unit(cross(sub(b, a), sub(c, a)));
    if (!n.some(Boolean)) return null;
    const vertices = [a, b, c];
    const edges = vertices.map((p, i) => {
        const e = sub(vertices[(i + 1) % 3], p),
            length = Math.hypot(...e);
        return {
            p,
            axis: e.map((v) => v / length),
            length,
            inward: cross(n, e),
        };
    });
    return {
        a,
        n,
        edges,
        lo: a.map((_, i) => Math.min(a[i], b[i], c[i]) - t),
        hi: a.map((_, i) => Math.max(a[i], b[i], c[i]) + t),
    };
}

function hierarchy(items: Patch[]): PatchTree {
    const lo = [Infinity, Infinity, Infinity],
        hi = lo.map(() => -Infinity);
    for (const p of items)
        for (let k = 0; k < 3; k++) {
            lo[k] = Math.min(lo[k], p.lo[k]);
            hi[k] = Math.max(hi[k], p.hi[k]);
        }
    if (items.length <= 8) return { lo, hi, items };
    const widths = hi.map((x, i) => x - lo[i]),
        k = widths.indexOf(Math.max(...widths));
    items.sort((a, b) => a.lo[k] + a.hi[k] - (b.lo[k] + b.hi[k]));
    const mid = items.length >> 1;
    return {
        lo,
        hi,
        left: hierarchy(items.slice(0, mid)),
        right: hierarchy(items.slice(mid)),
    };
}

function rayHit(tree: PatchTree, o: Vector, d: Vector, t: number) {
    let radius = Infinity,
        plane: Plane | null = null;

    function accept(r: number, face: Plane | null = null) {
        if (r >= 0 && r < radius) {
            radius = r;
            plane = face;
        }
    }

    function test(f: Patch) {
        if (o[2] < f.lo[2] || o[2] > f.hi[2]) return;
        const n = f.n;
        const h =
            (o[0] - f.a[0]) * n[0] +
            (o[1] - f.a[1]) * n[1] +
            (o[2] - f.a[2]) * n[2];
        const dn = d[0] * n[0] + d[1] * n[1];

        const inside = (p: number[]) =>
            f.edges.every(
                ({ p: q, inward: v }) =>
                    (p[0] - q[0]) * v[0] +
                        (p[1] - q[1]) * v[1] +
                        (p[2] - q[2]) * v[2] >=
                    -1e-10,
            );

        if (Math.abs(h) <= t && inside(o)) {
            accept(0);
            return;
        }
        if (Math.abs(dn) > 1e-12) {
            const r = ((dn > 0 ? -t : t) - h) / dn;
            if (r >= 0 && r < radius && inside(along(o, d, r)))
                accept(r, { n: f.n, k: dot(f.a, f.n) + (dn > 0 ? -t : t) });
        }
        for (const { p, axis, length } of f.edges) {
            const x = o[0] - p[0],
                y = o[1] - p[1],
                z = o[2] - p[2];
            const vv = x * x + y * y + z * z,
                vd = x * d[0] + y * d[1];
            const va = x * axis[0] + y * axis[1] + z * axis[2],
                da = d[0] * axis[0] + d[1] * axis[1];
            if (vv <= t * t) {
                accept(0);
                return;
            }
            const sphere = vd * vd - vv + t * t;
            if (sphere >= 0) accept(-vd - Math.sqrt(sphere));
            const A = 1 - da * da,
                B = vd - va * da,
                C = vv - va * va - t * t;
            if (C <= 0 && va >= 0 && va <= length) {
                accept(0);
                return;
            }
            const disc = B * B - A * C;
            if (A > 1e-12 && disc >= 0) {
                const r = (-B - Math.sqrt(disc)) / A,
                    s = va + r * da;
                if (s >= 0 && s <= length) accept(r);
            }
        }
    }

    function visit(node: PatchTree) {
        if (o[2] < node.lo[2] || o[2] > node.hi[2]) return;
        let near = 0,
            far = radius;
        for (let k = 0; k < 2; k++) {
            if (Math.abs(d[k]) < 1e-14) {
                if (o[k] < node.lo[k] || o[k] > node.hi[k]) return;
                continue;
            }
            const a = (node.lo[k] - o[k]) / d[k],
                b = (node.hi[k] - o[k]) / d[k];
            near = Math.max(near, Math.min(a, b));
            far = Math.min(far, Math.max(a, b));
            if (near > far) return;
        }
        if (node.items) {
            for (const f of node.items) test(f);
        } else {
            visit(node.left);
            visit(node.right);
        }
    }

    visit(tree);
    if (radius < 1e-7 || !Number.isFinite(radius))
        throw Error(
            'The wall fills the central cavity near height ' +
                o[2].toFixed(2) +
                ' mm.',
        );
    return { p: along(o, d, radius), plane };
}

// Join two loops using their common circumferential parameter. Extra vertices
// mark intersections or curvature on only one of the two sections.
function strip(a: ContourPoint[], b: ContourPoint[]) {
    const out = [];
    let i = 0,
        j = 0;
    while (i < a.length || j < b.length) {
        const left = a[i % a.length].p,
            right = b[j % b.length].p;
        const u = i + 1 < a.length ? a[i + 1].u : a.length > i ? 1 : Infinity;
        const v = j + 1 < b.length ? b[j + 1].u : b.length > j ? 1 : Infinity;
        if (u <= v) {
            out.push([left, a[(i + 1) % a.length].p, right]);
            i++;
        }
        if (v <= u) {
            out.push([a[i % a.length].p, b[(j + 1) % b.length].p, right]);
            j++;
        }
    }
    return out;
}

export function slipWall(
    rows: Rows,
    closed: boolean,
    t: number,
    vertical: Vector,
    closeTop: boolean = false,
) {
    const origin = rows[0][0],
        x = unit(sub(rows[0][1], origin)),
        y = unit(cross(vertical, x));
    if (!y.some(Boolean)) return null;

    const toLocal = (p: Vector) => {
        const v = sub(p, origin);
        return [dot(v, x), dot(v, y), dot(v, vertical)];
    };

    const world = (p: Vector) =>
        origin.map(
            (v, k) => v + x[k] * p[0] + y[k] * p[1] + vertical[k] * p[2],
        );

    const levels = rows.map((r) => r.map(toLocal));
    let prev = -Infinity;
    for (const row of levels) {
        const z = row[0][2];
        if (z <= prev || row.some((p) => Math.abs(p[2] - z) > 1e-7))
            return null;
        const o = row.reduce(
            (s, p) => [s[0] + p[0] / row.length, s[1] + p[1] / row.length],
            [0, 0],
        );
        if (
            row.some((p, i) => {
                const q = row[(i + 1) % row.length];
                return (
                    (p[0] - o[0]) * (q[1] - o[1]) -
                        (p[1] - o[1]) * (q[0] - o[0]) <=
                    1e-12
                );
            })
        )
            return null;
        prev = z;
    }
    const faces = [];
    for (let j = 1; j < levels.length; j++) {
        const a = levels[j - 1],
            b = levels[j];
        for (let i = 0; i < a.length; i++) {
            const k = (i + 1) % a.length;
            for (const f of [
                patch(a[i], a[k], b[k], t),
                patch(a[i], b[k], b[i], t),
            ])
                if (f) faces.push(f);
        }
    }
    const tree = hierarchy(faces),
        floor = closed ? t : 0,
        tolerance = Math.max(0.001, Math.min(0.02, t * 0.012));

    function contour(row: Vector[]) {
        const n = row.length,
            o = row.reduce(
                (s, p) => [s[0] + p[0] / n, s[1] + p[1] / n, row[0][2]],
                [0, 0, 0],
            );
        const angles = row.map((p) => Math.atan2(p[1] - o[1], p[0] - o[0]));

        const hit = (a: number) =>
            rayHit(tree, o, [Math.cos(a), Math.sin(a), 0], t);

        const vertices = angles.map(hit),
            loop: ContourPoint[] = [];

        function segment(
            a: number,
            b: number,
            left: ContourHit,
            right: ContourHit,
            u: number,
            v: number,
            depth: number,
        ) {
            // Where two flat fronts meet, solve their two plane equations at this
            // height and check the intersection is actually exposed to the cavity.
            if (left.plane && right.plane) {
                const { n: l, k: h } = left.plane,
                    { n: r, k: g } = right.plane,
                    det = l[0] * r[1] - l[1] * r[0];
                if (Math.abs(det) > 0.02) {
                    const H = h - l[2] * o[2],
                        G = g - r[2] * o[2];
                    const p = [
                        (H * r[1] - G * l[1]) / det,
                        (l[0] * G - r[0] * H) / det,
                        o[2],
                    ];
                    const angle =
                        a +
                        ((((Math.atan2(p[1] - o[1], p[0] - o[0]) - a) % TAU) +
                            TAU) %
                            TAU);
                    if (
                        angle > a + 1e-6 &&
                        angle < b - 1e-6 &&
                        Math.hypot(...sub(hit(angle).p, p)) < 1e-7
                    ) {
                        loop.push({
                            u: u + ((v - u) * (angle - a)) / (b - a),
                            p: world(p),
                        });
                        return;
                    }
                }
            }
            if (!depth) return;
            const mid = (a + b) / 2,
                m = hit(mid),
                chord = sub(right.p, left.p),
                s = dot(chord, chord);
            if (
                !s ||
                Math.hypot(...cross(sub(m.p, left.p), chord)) / Math.sqrt(s) <=
                    tolerance
            )
                return;
            segment(a, mid, left, m, u, (u + v) / 2, depth - 1);
            loop.push({ u: (u + v) / 2, p: world(m.p) });
            segment(mid, b, m, right, (u + v) / 2, v, depth - 1);
        }

        for (let i = 0; i < n; i++) {
            const k = (i + 1) % n,
                a = angles[i],
                b = angles[k] + (angles[k] <= a ? TAU : 0);
            loop.push({ u: i / n, p: world(vertices[i].p) });
            segment(a, b, vertices[i], vertices[k], i / n, (i + 1) / n, 4);
        }
        return loop;
    }

    const ceiling = levels[levels.length - 1][0][2] - (closeTop ? t : 0);
    if (ceiling <= floor)
        throw Error('Wall thickness leaves no space between the ends.');

    function atHeight(z: number) {
        const j = levels.findIndex((row) => row[0][2] >= z);
        const b = levels[j];
        if (!j || b[0][2] === z) return b;
        const a = levels[j - 1],
            f = (z - a[0][2]) / (b[0][2] - a[0][2]);
        return a.map((p, i) => along(p, sub(b[i], p), f));
    }

    const contours = [contour(atHeight(floor))];
    for (const r of levels)
        if (r[0][2] > floor + 1e-8 && r[0][2] < ceiling - 1e-8)
            contours.push(contour(r));
    contours.push(contour(atHeight(ceiling)));

    const boundary = (row: Vector[]) =>
        row.map((p, i) => ({ u: i / row.length, p }));

    const triangles: Triangles = [];

    function append(a: ContourPoint[], b: ContourPoint[]) {
        for (const face of strip(a, b)) triangles.push(face);
    }

    for (let j = 1; j < contours.length; j++)
        append(contours[j], contours[j - 1]);
    if (!closeTop)
        append(boundary(rows[rows.length - 1]), contours[contours.length - 1]);
    if (!closed) append(contours[0], boundary(rows[0]));
    return {
        triangles,
        floor: contours[0].map((v) => v.p),
        ceiling: contours[contours.length - 1].map((v) => v.p),
    };
}
