import type { MeshData, Rows, Triangles, Vector } from '../types';
import { slipWall } from './slipWall';

export const sub = (a: Vector, b: Vector): Vector => a.map((x, i) => x - b[i]);

export const cross = (a: Vector, b: Vector): Vector => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
];

export const dot = (a: Vector, b: Vector): number =>
    a.reduce((s, x, i) => s + x * b[i], 0);

export const unit = (a: Vector): Vector => {
    const d = Math.hypot(...a);
    return d ? a.map((x) => x / d) : [0, 0, 0];
};

export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

function ringNormal(ring: Vector[]) {
    const n = [0, 0, 0];
    for (let i = 0; i < ring.length; i++) {
        const v = cross(
            sub(ring[i], ring[0]),
            sub(ring[(i + 1) % ring.length], ring[0]),
        );
        for (let k = 0; k < 3; k++) n[k] += v[k];
    }
    return unit(n);
}

// Project onto the best-conditioned plane before clipping ears of a concave base.
export function cap(ring: Vector[]): Triangles {
    const normal = ringNormal(ring);
    if (!normal.some(Boolean)) return [];
    const axis = normal
        .map(Math.abs)
        .indexOf(Math.max(...normal.map(Math.abs)));
    const x = (axis + 1) % 3,
        y = (axis + 2) % 3,
        sign = Math.sign(normal[axis]);

    const turn = (a: Vector, b: Vector, c: Vector) =>
        sign * ((b[x] - a[x]) * (c[y] - a[y]) - (b[y] - a[y]) * (c[x] - a[x]));

    const center = ring.reduce(
        (s, p) => s.map((v, k) => v + p[k] / ring.length),
        [0, 0, 0],
    );
    if (ring.every((p, i) => turn(center, p, ring[(i + 1) % ring.length]) > 0))
        return ring.map((p, i) => [center, p, ring[(i + 1) % ring.length]]);
    const points = ring.slice(),
        tris = [];
    while (points.length > 3) {
        let found = false;
        for (let i = 0; i < points.length; i++) {
            const a = points[(i + points.length - 1) % points.length],
                b = points[i],
                c = points[(i + 1) % points.length];
            if (turn(a, b, c) <= 0) continue;
            if (
                points.some(
                    (p) =>
                        p !== a &&
                        p !== b &&
                        p !== c &&
                        turn(a, b, p) >= 0 &&
                        turn(b, c, p) >= 0 &&
                        turn(c, a, p) >= 0,
                )
            )
                continue;
            tris.push([a, b, c]);
            points.splice(i, 1);
            found = true;
            break;
        }
        if (!found)
            throw Error(
                'The bottom contour crosses itself or has overlapping edges.',
            );
    }
    tris.push(points);
    return tris;
}

export function ceramicSkin(
    rows: Rows,
    closed: boolean,
    t: number,
    closeTop: boolean = false,
): MeshData[] {
    const parts = [];
    const first = rows[0],
        last = rows[rows.length - 1],
        bottom = ringNormal(first);
    if (closed) parts.push({ triangles: cap(first).map((f) => f.reverse()) });
    if (closeTop) parts.push({ triangles: cap(last) });
    if (!t) return parts;
    if (!Number.isFinite(t) || t <= 0)
        throw Error('Wall thickness must be positive.');
    const height = dot(sub(last[0], first[0]), bottom);
    if (closed && height <= t)
        throw Error(
            'Thickness exceeds the available base height or the base is inverted.',
        );
    const wall = slipWall(rows, closed, t, bottom, closeTop);
    if (wall) {
        parts.push({ triangles: wall.triangles });
        if (closed) parts.push({ triangles: cap(wall.floor) });
        if (closeTop)
            parts.push({
                triangles: cap(wall.ceiling).map((f) => f.reverse()),
            });
        return parts;
    }
    const inner = rows.map((row, j) =>
        row.map((p, i) => {
            const du = sub(
                row[(i + 1) % row.length],
                row[(i + row.length - 1) % row.length],
            );
            const dv = sub(
                rows[Math.min(j + 1, rows.length - 1)][i],
                rows[Math.max(0, j - 1)][i],
            );
            const normal = unit(cross(du, dv));
            if (!normal.some(Boolean))
                throw Error(
                    'An offset wall needs non-collapsed, regular profile rings.',
                );
            const q = p.map((x, k) => x - t * normal[k]);
            return q;
        }),
    );

    function trimEnd(rings: Rows, edge: Vector[], normal: Vector) {
        for (let i = 0; i < edge.length; i++) {
            const level = (p: Vector) => dot(sub(p, edge[i]), normal) - t;

            const j = rings.findIndex((row) => level(row[i]) >= 0);
            if (j < 1)
                throw Error(
                    'The cap cannot meet the offset wall at this thickness.',
                );
            const a = rings[j - 1][i],
                b = rings[j][i],
                f = -level(a) / (level(b) - level(a));
            const foot = a.map((v, k) => mix(v, b[k], f));
            for (let k = 0; k < j; k++) rings[k][i] = foot;
        }
    }

    if (closed) trimEnd(inner, first, bottom);
    if (closeTop)
        trimEnd(
            inner.slice().reverse(),
            last,
            ringNormal(last).map((v) => -v),
        );
    for (let j = 0; j < rows.length; j++)
        for (let i = 0; i < first.length; i++) {
            const k = (i + 1) % first.length;
            if (
                dot(
                    sub(inner[j][k], inner[j][i]),
                    sub(rows[j][k], rows[j][i]),
                ) <= 0
            )
                throw Error(
                    'Wall offset folds at this thickness. Reduce the value.',
                );
        }
    parts.push({ rows: inner.slice().reverse() });
    if (closeTop)
        parts.push({
            triangles: cap(inner[inner.length - 1]).map((f) => f.reverse()),
        });
    else parts.push({ rows: [last, inner[inner.length - 1]] });
    if (closed) parts.push({ triangles: cap(inner[0]) });
    else parts.push({ rows: [inner[0], first] });
    return parts;
}
