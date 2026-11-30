import { place } from '../compile';
import type { GeometryNode, Rows, Triangles, Vector } from '../types';
import { cap, ceramicSkin, cross, dot, sub } from './ceramic';
import { angularSamples, surfaceRows } from './sampling';

interface UnionFace {
    pts: Vector[];
    temporary: boolean;
    n: Vector;
    bounds: Vector[];
}
interface Polygon {
    poly: Vector[];
    temporary: boolean;
}
type FaceTree<T = UnionFace> = { bounds: Vector[] } & (
    | { items: T[]; left?: never; right?: never }
    | { items?: never; left: FaceTree<T>; right: FaceTree<T> }
);

const axes = [0, 1, 2];

const middle = (pts: Vector[]) =>
    axes.map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length);

const box = (pts: Vector[]) => [
    axes.map((k) => Math.min(...pts.map((p) => p[k]))),
    axes.map((k) => Math.max(...pts.map((p) => p[k]))),
];

const overlaps = (a: Vector[], b: Vector[], e: number) =>
    axes.every((k) => a[0][k] <= b[1][k] + e && b[0][k] <= a[1][k] + e);

function index<T extends { bounds: Vector[] }>(items: T[]): FaceTree<T> {
    const bounds = [
        axes.map((k) =>
            items.reduce((v, t) => Math.min(v, t.bounds[0][k]), Infinity),
        ),
        axes.map((k) =>
            items.reduce((v, t) => Math.max(v, t.bounds[1][k]), -Infinity),
        ),
    ];
    if (items.length <= 10) return { bounds, items };
    const spans = sub(bounds[1], bounds[0]),
        k = spans.indexOf(Math.max(...spans));
    items.sort(
        (a, b) =>
            a.bounds[0][k] + a.bounds[1][k] - b.bounds[0][k] - b.bounds[1][k],
    );
    const mid = items.length >> 1;
    return {
        bounds,
        left: index(items.slice(0, mid)),
        right: index(items.slice(mid)),
    };
}

function query<T extends { bounds: Vector[] }>(
    tree: FaceTree<T>,
    bounds: Vector[],
    e: number,
    out: T[] = [],
) {
    if (!overlaps(tree.bounds, bounds, e)) return out;
    if (tree.items) {
        for (const item of tree.items)
            if (overlaps(item.bounds, bounds, e)) out.push(item);
    } else {
        query(tree.left, bounds, e, out);
        query(tree.right, bounds, e, out);
    }
    return out;
}

function face(pts: Vector[], temporary: boolean = false) {
    const n = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])),
        len = Math.hypot(...n);
    if (!len) return null;
    return { pts, temporary, n: n.map((v) => v / len), bounds: box(pts) };
}

function rowTriangles(rows: Rows) {
    const out = [];
    for (let j = 1; j < rows.length; j++)
        for (let i = 0; i < rows[j].length; i++) {
            const k = (i + 1) % rows[j].length,
                a = rows[j - 1],
                b = rows[j];
            out.push([a[i], a[k], b[k]], [a[i], b[k], b[i]]);
        }
    return out;
}

function closed(n: GeometryNode): UnionFace[] {
    if (n.type === 'union') {
        if (n.children.length !== 2) throw Error('Union needs two surfaces.');
        return merge(closed(n.children[0]), closed(n.children[1]))
            .map((f) =>
                face(
                    f.pts.map((p) => place(p, n)),
                    f.temporary,
                ),
            )
            .filter((f): f is UnionFace => f !== null);
    }
    const rows = surfaceRows(n, angularSamples(n));
    const faces = rowTriangles(rows).map((t) => face(t));
    for (const part of ceramicSkin(
        rows,
        n.closeBottom,
        n.thickness ?? 0,
        n.closeTop,
    )) {
        for (const t of part.triangles ?? rowTriangles(part.rows ?? []))
            faces.push(face(t));
    }
    if (!n.thickness) {
        const first = rows[0],
            last = rows[rows.length - 1];
        const periodic = first.every(
            (p, i) => Math.hypot(...sub(p, last[i])) < 1e-8,
        );
        if (!periodic) {
            if (!n.closeBottom)
                for (const t of cap(first)) faces.push(face(t.reverse(), true));
            if (!n.closeTop)
                for (const t of cap(last)) faces.push(face(t, true));
        }
    }
    const valid = faces.filter((f): f is UnionFace => f !== null);
    if (!valid.length) throw Error('Union needs two nonempty surfaces.');
    const origin = valid[0].pts[0];
    const volume = valid.reduce(
        (sum, { pts: [a, b, c] }) =>
            sum + dot(sub(a, origin), cross(sub(b, origin), sub(c, origin))),
        0,
    );
    if (!volume)
        throw Error('A union operand must enclose a volume when capped.');
    return volume < 0
        ? valid.map((f) => face(f.pts.slice().reverse(), f.temporary)!)
        : valid;
}

const distance = (p: Vector, origin: Vector, n: number[]) =>
    dot(sub(p, origin), n);

function split(poly: Vector[], origin: Vector, n: Vector, e: number) {
    const ds = poly.map((p) => distance(p, origin, n));
    if (!ds.some((d) => d > e) || !ds.some((d) => d < -e)) return [poly];
    const front = [],
        back = [];
    for (let i = 0; i < poly.length; i++) {
        const j = (i + 1) % poly.length,
            d = ds[i],
            b = ds[j],
            p = poly[i];
        if (d >= -e) front.push(p);
        if (d <= e) back.push(p);
        if ((d > e && b < -e) || (d < -e && b > e)) {
            const t = d / (d - b),
                q = p.map((v, k) => v + t * (poly[j][k] - v));
            front.push(q);
            back.push(q);
        }
    }
    return [front, back];
}

function inTriangle(p: Vector, f: UnionFace, e: number) {
    return f.pts.every((a, i) => {
        const edge = sub(f.pts[(i + 1) % 3], a);
        return dot(cross(edge, sub(p, a)), f.n) >= -e * Math.hypot(...edge);
    });
}

// Cast a skew ray so axis-aligned sheets do not systematically hit shared edges.
const ray = [1, 0.319471, 0.172931];

function outside(p: Vector, tree: FaceTree, e: number) {
    const hits: number[] = [],
        pending = [tree];
    while (pending.length) {
        const node = pending.pop()!;
        let enter = 0,
            exit = Infinity;
        for (const k of axes) {
            enter = Math.max(enter, (node.bounds[0][k] - e - p[k]) / ray[k]);
            exit = Math.min(exit, (node.bounds[1][k] + e - p[k]) / ray[k]);
        }
        if (exit < enter) continue;
        if (!node.items) {
            pending.push(node.left, node.right);
            continue;
        }
        for (const f of node.items) {
            const d = dot(ray, f.n);
            if (Math.abs(d) < 1e-12) continue;
            const t = distance(f.pts[0], p, f.n) / d;
            if (
                t > e &&
                inTriangle(
                    p.map((v, k) => v + t * ray[k]),
                    f,
                    e * 0.01,
                )
            )
                hits.push(t);
        }
    }
    hits.sort((a, b) => a - b);
    return hits.filter((v, i) => !i || v - hits[i - 1] > e).length % 2 === 0;
}

// Limit splitting to the actual intersection segment or coplanar footprint.
function interval(poly: Vector[], ds: number[], axis: Vector, e: number) {
    const values = [];
    for (let i = 0; i < poly.length; i++) {
        const j = (i + 1) % poly.length,
            d = ds[i],
            b = ds[j],
            v = dot(poly[i], axis);
        if (Math.abs(d) <= e) values.push(v);
        if ((d > e && b < -e) || (d < -e && b > e))
            values.push(v + ((dot(poly[j], axis) - v) * d) / (d - b));
    }
    return [Math.min(...values), Math.max(...values)];
}

function subtractFootprint(poly: Vector[], g: UnionFace, e: number) {
    const outside = [];
    let inside = poly;
    for (let i = 0; i < 3; i++) {
        const a = g.pts[i],
            n = cross(g.n, sub(g.pts[(i + 1) % 3], a)),
            len = Math.hypot(...n),
            unit = n.map((v) => v / len);
        const ds = inside.map((p) => distance(p, a, unit));
        if (Math.max(...ds) <= e) return [poly];
        if (Math.min(...ds) < -e) {
            const [keep, off] = split(inside, a, unit, e);
            inside = keep;
            outside.push(off);
        }
    }
    return outside;
}

function clipFaces(
    source: UnionFace[],
    other: FaceTree,
    first: boolean,
    e: number,
    out: Polygon[],
) {
    for (const f of source) {
        const candidates = query(other, f.bounds, e),
            coplanar: UnionFace[] = [];
        let fragments = [f.pts];
        for (const g of candidates) {
            const ds = f.pts.map((p) => distance(p, g.pts[0], g.n));
            if (ds.every((v) => Math.abs(v) <= e)) {
                coplanar.push(g);
                const preferred =
                    dot(f.n, g.n) > 0 &&
                    (f.temporary === g.temporary ? first : !f.temporary);
                if (!preferred)
                    fragments = fragments.flatMap((poly) =>
                        subtractFootprint(poly, g, e),
                    );
            } else if (Math.min(...ds) < -e && Math.max(...ds) > e) {
                const otherDistances = g.pts.map((p) =>
                    distance(p, f.pts[0], f.n),
                );
                const line = cross(f.n, g.n),
                    len = Math.hypot(...line);
                if (len < 1e-12) continue;
                const axis = line.map((v) => v / len),
                    cut = interval(g.pts, otherDistances, axis, e);
                fragments = fragments.flatMap((poly) => {
                    const extent = interval(
                        poly,
                        poly.map((p) => distance(p, g.pts[0], g.n)),
                        axis,
                        e,
                    );
                    return Math.min(extent[1], cut[1]) -
                        Math.max(extent[0], cut[0]) >
                        e
                        ? split(poly, g.pts[0], g.n, e)
                        : [poly];
                });
            }
        }
        for (const poly of fragments) {
            const p = middle(poly),
                same = coplanar.find((g) => inTriangle(p, g, e * 0.05));
            // A real face takes precedence over a coincident temporary cap.
            if (
                same
                    ? dot(f.n, same.n) > 0 &&
                      (f.temporary === same.temporary ? first : !f.temporary)
                    : outside(p, other, e)
            )
                out.push({ poly, temporary: f.temporary });
        }
    }
}

// Propagate edge split points to neighboring patches before triangulating.
function stitch(polys: Polygon[], e: number) {
    const points = new Map<string, { p: Vector; bounds: Vector[] }>(),
        key = (p: Vector) => p.map((v) => Math.round(v / e)).join(',');

    for (const f of polys)
        f.poly = f.poly.map((p) => {
            const k = key(p);
            if (!points.has(k)) points.set(k, { p, bounds: [p, p] });
            return points.get(k)!.p;
        });
    const tree = index([...points.values()]),
        out = [];
    for (const { poly, temporary } of polys) {
        const ring: Vector[] = [];
        for (let i = 0; i < poly.length; i++) {
            const a = poly[i],
                b = poly[(i + 1) % poly.length],
                d = sub(b, a),
                len = Math.hypot(...d);
            if (len <= e) continue;
            const v = d.map((x) => x / len),
                between = [];
            for (const { p } of query(tree, box([a, b]), e)) {
                const delta = sub(p, a),
                    t = dot(delta, v);
                if (t > e && t < len - e && Math.hypot(...cross(delta, v)) <= e)
                    between.push({ p, t });
            }
            between.sort((a, b) => a.t - b.t);
            ring.push(a, ...between.map((x) => x.p));
        }
        const tris =
            ring.length === 3
                ? [ring]
                : ring.map((p, i) => [
                      middle(poly),
                      p,
                      ring[(i + 1) % ring.length],
                  ]);
        for (const tri of tris) {
            const f = face(tri, temporary);
            if (f) out.push(f);
        }
    }
    return out;
}

function merge(a: UnionFace[], b: UnionFace[]) {
    const ta = index([...a]),
        tb = index([...b]);
    const e =
        Math.max(
            1,
            ...sub(ta.bounds[1], ta.bounds[0]),
            ...sub(tb.bounds[1], tb.bounds[0]),
        ) * 1e-9;
    if (!overlaps(ta.bounds, tb.bounds, e)) return [...a, ...b];
    const out: Polygon[] = [];
    clipFaces(a, tb, true, e, out);
    clipFaces(b, ta, false, e, out);
    return stitch(out, e);
}

export const unionTriangles = (n: GeometryNode): Triangles =>
    closed(n)
        .filter((f) => !f.temporary)
        .map((f) => f.pts);
