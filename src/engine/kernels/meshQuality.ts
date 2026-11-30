import type { Triangles, Vector } from '../types';

// Improve a coplanar patch while keeping its complete boundary fixed. Adjacent
// patches can therefore be meshed independently without opening their seams.
export function refinePatch(faces: Triangles) {
    if (faces.length < 2) return faces;

    const length2 = (a: number[], b: number[]) =>
        (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

    function quality(a: number[], b: number[], c: number[]) {
        const ux = b[0] - a[0],
            uy = b[1] - a[1],
            uz = b[2] - a[2];
        const vx = c[0] - a[0],
            vy = c[1] - a[1],
            vz = c[2] - a[2];
        return (
            Math.hypot(
                uy * vz - uz * vy,
                uz * vx - ux * vz,
                ux * vy - uy * vx,
            ) / Math.max(length2(a, b), length2(b, c), length2(c, a))
        );
    }

    const ids = new Map<string, number>(),
        points: Vector[] = [];

    function index(p: Vector) {
        const key = p.join(',');
        if (!ids.has(key)) {
            ids.set(key, points.length);
            points.push(p);
        }
        return ids.get(key)!;
    }

    const triangles = faces.map((f) => f.map(index));
    const limit = triangles.length * 4 + 32;
    for (let pass = 0; pass < 48; pass++) {
        const edges = new Map<string, [number, number]>(),
            pairs: [[number, number], number, number, number, number][] = [];
        triangles.forEach((tri, i) => {
            for (let j = 0; j < 3; j++) {
                const a = tri[j],
                    b = tri[(j + 1) % 3],
                    key = Math.min(a, b) + ',' + Math.max(a, b);
                if (edges.has(key))
                    pairs.push([edges.get(key)!, i, a, b, tri[(j + 2) % 3]]);
                else edges.set(key, [i, tri[(j + 2) % 3]]);
            }
        });
        const used = new Set<number>();
        let changed = false;

        const q = (a: number, b: number, c: number) =>
            quality(points[a], points[b], points[c]);

        for (const [[i, d], j, a, b, c] of pairs) {
            if (used.has(i) || used.has(j)) continue;
            const old = Math.min(q(a, b, c), q(b, a, d));
            const next = Math.min(q(c, d, b), q(d, c, a));
            if (
                next <= old * 1.0001 ||
                edges.has(Math.min(c, d) + ',' + Math.max(c, d))
            )
                continue;

            // The replacement triangles must both face the original normal.
            const normal = (u: number, v: number, w: number) => {
                const p = points[u],
                    s = points[v],
                    t = points[w];
                const x = s[0] - p[0],
                    y = s[1] - p[1],
                    z = s[2] - p[2],
                    h = t[0] - p[0],
                    k = t[1] - p[1],
                    l = t[2] - p[2];
                return [y * l - z * k, z * h - x * l, x * k - y * h];
            };

            const n = normal(a, b, c);
            if (
                [normal(c, d, b), normal(d, c, a)].some(
                    (v) => v.reduce((s, x, k) => s + x * n[k], 0) <= 0,
                )
            )
                continue;
            triangles[j] = [c, d, b];
            triangles[i] = [d, c, a];
            used.add(i);
            used.add(j);
            changed = true;
        }
        if (changed && pass % 5 !== 4) continue;
        for (const [[i, d], j, a, b, c] of pairs) {
            if (triangles.length + 2 > limit) break;
            if (used.has(i) || used.has(j)) continue;
            const edge = length2(points[a], points[b]);
            if (
                Math.min(q(a, b, c), q(b, a, d)) >= 0.23 ||
                [c, d].some(
                    (v) =>
                        Math.max(
                            length2(points[v], points[a]),
                            length2(points[v], points[b]),
                        ) >
                        edge * 1.06,
                )
            )
                continue;
            const mid = points.length;
            points.push(points[a].map((x, k) => (x + points[b][k]) / 2));
            triangles[j] = [a, mid, c];
            triangles[i] = [b, mid, d];
            triangles.push([mid, b, c], [mid, a, d]);
            used.add(i);
            used.add(j);
            changed = true;
        }
        if (!changed) break;
    }
    return triangles.map((f) => f.map((i) => points[i]));
}
