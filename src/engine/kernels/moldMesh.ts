import type { Rows, Triangles, Vector } from '../types';
// Boundary vertices shared by adjacent patches must survive planar simplification.
import { cross, dot, sub } from './ceramic';
import { refinePatch } from './meshQuality';
import { reservoirShoulder } from './reservoirShoulder';

const key = (p: Vector) => p.map((v) => Math.round(v * 1e8)).join(',');

export const flip = (faces: Triangles) => faces.map(([a, b, c]) => [c, b, a]);

export function mapped(faces: Triangles, fn: (point: Vector) => Vector) {
    const cache = new Map<Vector, Vector>();
    return faces.map((tri) =>
        tri.map((p) => {
            if (!cache.has(p)) cache.set(p, fn(p));
            return cache.get(p)!;
        }),
    );
}

export function boundary(faces: Triangles) {
    const edges = new Map<string, [Vector, Vector]>();
    for (const tri of faces)
        for (let i = 0; i < 3; i++) {
            const a = tri[i],
                b = tri[(i + 1) % 3],
                ka = key(a),
                kb = key(b);
            if (ka === kb) continue;
            const id = ka < kb ? ka + '|' + kb : kb + '|' + ka;
            if (edges.has(id)) edges.delete(id);
            else edges.set(id, [a, b]);
        }
    return [...edges.values()];
}

export function slab(
    front: Triangles,
    fn: (point: Vector) => Vector,
    record?:
        | ((
              a: Vector,
              b: Vector,
              backA: Vector,
              backB: Vector,
              faces: Triangles,
          ) => void)
        | undefined,
) {
    const cache = new Map<Vector, Vector>(),
        to = (p: Vector) => {
            if (!cache.has(p)) cache.set(p, fn(p));
            return cache.get(p)!;
        };

    const out = [...front, ...flip(mapped(front, to))];
    for (const [a, b] of boundary(front)) {
        record?.(a, b, to(a), to(b), out);
        out.push([b, a, to(a)], [b, to(a), to(b)]);
    }
    return out;
}

export function planar(loop: Vector[], normal: Vector) {
    const axis = normal
        .map(Math.abs)
        .indexOf(Math.max(...normal.map(Math.abs)));
    const x = (axis + 1) % 3,
        y = (axis + 2) % 3,
        sign = Math.sign(normal[axis]);

    const turn = (a: number[], b: number[], c: number[]) =>
        sign * ((b[x] - a[x]) * (c[y] - a[y]) - (b[y] - a[y]) * (c[x] - a[x]));

    const area = loop.reduce(
        (sum, p, i) => sum + turn(loop[0], p, loop[(i + 1) % loop.length]),
        0,
    );
    if (area < 0) loop = loop.slice().reverse();
    const corners = [],
        chains = new Map<Vector, { end: Vector; extra: Vector[] }>(),
        triangles: Triangles = [];
    for (let i = 0; i < loop.length; i++) {
        const a = loop[(i + loop.length - 1) % loop.length],
            b = loop[i],
            c = loop[(i + 1) % loop.length];
        if (Math.abs(turn(a, b, c)) > 1e-10) corners.push(i);
    }
    for (let i = 0; i < corners.length; i++) {
        const start = corners[i],
            end = corners[(i + 1) % corners.length],
            extra = [];
        for (
            let j = (start + 1) % loop.length;
            j !== end;
            j = (j + 1) % loop.length
        )
            extra.push(loop[j]);
        if (extra.length) chains.set(loop[start], { end: loop[end], extra });
    }
    const verts = corners.map((i) => loop[i]);

    function triangle(a: Vector, b: Vector, c: Vector) {
        const ring = [a, b, c],
            perimeter = [];
        for (let i = 0; i < 3; i++) {
            const p = ring[i],
                chain = chains.get(p);
            perimeter.push(p);
            if (chain?.end === ring[(i + 1) % 3])
                perimeter.push(...chain.extra);
        }
        if (perimeter.length === 3) {
            triangles.push(ring);
            return;
        }
        const center = a.map((v, k) => (v + b[k] + c[k]) / 3);
        for (let i = 0; i < perimeter.length; i++)
            triangles.push([
                center,
                perimeter[i],
                perimeter[(i + 1) % perimeter.length],
            ]);
    }

    while (verts.length > 3) {
        let clipped = false;
        for (let i = 0; i < verts.length; i++) {
            const a = verts[(i + verts.length - 1) % verts.length],
                b = verts[i],
                c = verts[(i + 1) % verts.length];
            if (turn(a, b, c) <= 1e-11) continue;
            if (
                verts.some(
                    (p) =>
                        p !== a &&
                        p !== b &&
                        p !== c &&
                        turn(a, b, p) >= -1e-11 &&
                        turn(b, c, p) >= -1e-11 &&
                        turn(c, a, p) >= -1e-11,
                )
            )
                continue;
            triangle(a, b, c);
            verts.splice(i, 1);
            clipped = true;
            break;
        }
        if (!clipped) throw Error('Could not triangulate a flat mold panel.');
    }
    if (verts.length === 3) triangle(verts[0], verts[1], verts[2]);
    return refinePatch(triangles);
}

export function clipVase(
    rows: Rows,
    cx: number,
    cy: number,
    start: number,
    step: number,
    high: number,
) {
    const planes = [
        [-Math.sin(start), Math.cos(start)],
        [Math.sin(start + step), -Math.cos(start + step)],
    ];
    const faces: Triangles = [],
        sourceFaces: number[] = [],
        vertices = new Map<string, Vector>(),
        eps = 1e-8;
    let sourceIndex = -1;

    function weld(p: Vector) {
        const k = key(p);
        if (!vertices.has(k)) vertices.set(k, p);
        return vertices.get(k)!;
    }

    function cut(tri: Vector[]) {
        sourceIndex++;
        let poly = tri;
        for (const [x, y] of planes) {
            const out = [],
                ds = poly.map((p) => (p[0] - cx) * x + (p[1] - cy) * y);
            for (let i = 0; i < poly.length; i++) {
                const j = (i + 1) % poly.length,
                    a = poly[i],
                    b = poly[j];
                if (ds[i] >= -eps) out.push(a);
                if (
                    (ds[i] < -eps && ds[j] > eps) ||
                    (ds[i] > eps && ds[j] < -eps)
                ) {
                    const t = ds[i] / (ds[i] - ds[j]);
                    out.push(a.map((v, k) => v + (b[k] - v) * t));
                }
            }
            poly = out;
            if (poly.length < 3) return;
        }
        for (let i = 1; i + 1 < poly.length; i++) {
            const tri = [poly[0], poly[i], poly[i + 1]].map(weld);
            if (
                Math.hypot(...cross(sub(tri[1], tri[0]), sub(tri[2], tri[0]))) >
                1e-9
            ) {
                faces.push(tri);
                sourceFaces.push(sourceIndex);
            }
        }
    }

    const rings = [
        ...rows,
        rows[rows.length - 1].map(([x, y]) => [x, y, high]),
    ];
    for (let j = 1; j < rings.length; j++)
        for (let i = 0; i < rings[j].length; i++) {
            const k = (i + 1) % rings[j].length,
                a = rings[j - 1][i],
                b = rings[j - 1][k],
                c = rings[j][k],
                d = rings[j][i];
            cut([a, b, c]);
            cut([a, c, d]);
        }
    const bodyEnd = sourceFaces.findIndex(
        (i) => i >= 2 * rows[0].length * (rows.length - 1),
    );
    const body = faces.slice(0, bodyEnd),
        collarPoints = new Set(faces.slice(bodyEnd).flat());
    const lipPoints = body.flat().filter((p) => collarPoints.has(p));
    const border = boundary(faces),
        foot: Vector[] = [],
        rim: Vector[] = [],
        left: Vector[] = [],
        right: Vector[] = [];
    for (const [a, b] of border) {
        const z = rows[0][0][2],
            sameZ = (v: number) =>
                Math.abs(a[2] - v) < eps && Math.abs(b[2] - v) < eps;

        const list = sameZ(z)
            ? foot
            : sameZ(high)
              ? rim
              : dot(
                      [Math.cos(start), Math.sin(start), 0],
                      sub(a, [cx, cy, 0]),
                  ) > 0 &&
                  Math.abs(
                      (a[0] - cx) * planes[0][0] + (a[1] - cy) * planes[0][1],
                  ) < eps &&
                  Math.abs(
                      (b[0] - cx) * planes[0][0] + (b[1] - cy) * planes[0][1],
                  ) < eps
                ? left
                : right;
        list.push(a, b);
    }

    const angle = (p: number[]) => {
        const v = Math.atan2(p[1] - cy, p[0] - cx) - start;
        return (v + Math.PI * 4 + 1e-10) % (Math.PI * 2);
    };

    const ordered = (points: Vector[], fn: (point: Vector) => number) =>
        [...new Set(points)].sort((a, b) => fn(a) - fn(b));

    function seam(edges: Vector[]) {
        // A tilted profile can descend locally along a radial cut. Follow the
        // clipped edge chain from foot to collar, independently of vertex height.
        const neighbors = new Map<Vector, Vector[]>();

        function link(a: Vector, b: Vector) {
            if (!neighbors.has(a)) neighbors.set(a, []);
            neighbors.get(a)!.push(b);
        }

        for (let i = 0; i < edges.length; i += 2) {
            link(edges[i], edges[i + 1]);
            link(edges[i + 1], edges[i]);
        }
        const ends = [...neighbors.keys()].filter(
            (p) => neighbors.get(p)!.length === 1,
        );
        if (ends.length !== 2)
            throw Error(
                'A radial cut has multiple contours. Try a different piece count.',
            );
        const chain = [];
        let prev: Vector | null = null,
            p = ends.find((v) => Math.abs(v[2] - rows[0][0][2]) < eps);
        while (p && chain.length <= neighbors.size) {
            chain.push(p);
            const next: Vector | undefined = neighbors
                .get(p)!
                .find((v) => v !== prev);
            prev = p;
            p = next;
        }
        if (chain.length !== neighbors.size || p)
            throw Error(
                'The radial seam does not connect the foot to the rim.',
            );
        return chain;
    }

    const lip = ordered(lipPoints, angle);
    const strip = reservoirShoulder(lip, cx, cy, start + step / 2);
    if (!strip) return null;
    const { shoulder, faces: reservoir } = strip;
    const mouth = shoulder.map(([x, y]) => [x, y, high]);
    for (let j = 1; j < shoulder.length; j++) {
        reservoir.push(
            [shoulder[j - 1], shoulder[j], mouth[j]],
            [shoulder[j - 1], mouth[j], mouth[j - 1]],
        );
    }
    const sides = [seam(left), seam(right)].map((chain, i) => {
        const j = i ? lip.length - 1 : 0,
            end = chain.indexOf(lip[j]);
        if (end < 0) throw Error('The reservoir cannot meet this radial seam.');
        return chain.slice(0, end + 1);
    });
    return {
        body,
        reservoir,
        lip,
        shoulder,
        faces: body.concat(reservoir),
        sourceFaces: sourceFaces.slice(0, bodyEnd),
        foot: ordered(foot, angle),
        rim: mouth,
        bodySides: sides,
        left: [...sides[0], shoulder[0], mouth[0]],
        right: [
            ...sides[1],
            shoulder[shoulder.length - 1],
            mouth[mouth.length - 1],
        ],
    };
}

export type VaseCut = NonNullable<ReturnType<typeof clipVase>>;
