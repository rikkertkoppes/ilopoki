import type { Rows, Triangles, Vector } from '../types';

export interface ShadedGeometry {
    vertices: Float32Array;
    indices: Uint32Array;
    wire: Uint32Array | null;
}

// Split a vertex normal at boundaries and edges steeper than 30 degrees.
// Weight each corner by its angle, so long skinny triangles do not dominate.
// Transfer the source cell's corner normals to vertices created by clipping.
export function clippedNormals(
    source: ShadedGeometry,
    faces: Triangles,
    sourceFaces: number[],
    inverted: boolean,
) {
    const normals = new Float32Array(faces.length * 9);
    const { vertices, indices } = source;
    for (let f = 0; f < faces.length; f++) {
        const start = 3 * sourceFaces[f],
            offsets = [0, 1, 2].map((k) => 6 * indices[start + k]);
        const [a, b, c] = offsets;

        const edge = (i: number, j: number) =>
            [0, 1, 2].map((k) => vertices[j + k] - vertices[i + k]);

        const u = edge(a, b),
            v = edge(a, c);

        const cross = (p: number[], q: number[], i: number, j: number) =>
            p[i] * q[j] - p[j] * q[i];

        const determinants = [
            cross(u, v, 1, 2),
            cross(u, v, 2, 0),
            cross(u, v, 0, 1),
        ];
        const axis = determinants.reduce(
            (best, x, k) =>
                Math.abs(x) > Math.abs(determinants[best]) ? k : best,
            0,
        );
        const i = (axis + 1) % 3,
            j = (axis + 2) % 3,
            det = determinants[axis];
        for (let k = 0; k < 3; k++) {
            const p = faces[f][inverted ? 2 - k : k],
                d = p.map((x, t) => x - vertices[a + t]);
            const s = det ? cross(d, v, i, j) / det : 0,
                t = det ? cross(u, d, i, j) / det : 0;
            for (let h = 0; h < 3; h++)
                normals[9 * f + 3 * k + h] =
                    (inverted ? -1 : 1) *
                    ((1 - s - t) * vertices[a + 3 + h] +
                        s * vertices[b + 3 + h] +
                        t * vertices[c + 3 + h]);
        }
    }
    return normals;
}

const smoothCosine = Math.cos(Math.PI / 6);

export function shadedGeometry(
    rows: Rows | null | undefined,
    triangles: Triangles | null | undefined,
): { vertices: Float32Array; indices: Uint32Array; wire: Uint32Array | null } {
    if (!rows && !triangles) throw new Error('Mesh geometry is missing.');
    const skin = triangles?.skinNormals;
    const points: Vector[] = [],
        ids = new Map<string, number>(),
        byPoint = new WeakMap<Vector, number>();

    function pointId(p: Vector) {
        let id = byPoint.get(p);
        if (id !== undefined) return id;
        const key =
            Math.fround(p[0]) +
            ',' +
            Math.fround(p[1]) +
            ',' +
            Math.fround(p[2]);
        id = ids.get(key);
        if (id === undefined) {
            id = points.length;
            points.push(p);
            ids.set(key, id);
        }
        byPoint.set(p, id);
        return id;
    }

    const count = triangles
        ? triangles.length
        : 2 * rows![0].length * (rows!.length - 1);
    const corners = new Uint32Array(3 * count);
    const parent = new Int32Array(3 * count),
        wire = [];
    if (triangles) {
        for (let f = 0; f < count; f++)
            for (let k = 0; k < 3; k++)
                corners[3 * f + k] = pointId(triangles[f][k]);
    } else if (rows) {
        const n = rows[0].length;
        const rings = rows.map((r) => r.map(pointId));
        let corner = 0;
        for (let j = 0; j < rings.length - 1; j++)
            for (let i = 0; i < n; i++) {
                const k = (i + 1) % n,
                    a = rings[j][i],
                    b = rings[j][k],
                    c = rings[j + 1][k],
                    d = rings[j + 1][i];
                corners.set([a, b, c, a, c, d], corner);
                if (j % 4 === 0) wire.push(corner, corner + 1);
                if (j === rings.length - 2) wire.push(corner + 4, corner + 5);
                if (i % 4 === 0) wire.push(corner + 3, corner + 5);
                corner += 6;
            }
    }

    const next = (i: number) => (i % 3 === 2 ? i - 2 : i + 1);

    const smoothEdges = new Map<number, number>(),
        cornerNormals = new Float32Array(corners.length * 3);
    const angles = new Float32Array(corners.length);

    const root = (i: number) => {
        while (parent[i] !== i) {
            i = parent[i] = parent[parent[i]];
        }
        return i;
    };

    function cornerAt(origin: number[], first: number[], second: number[]) {
        const x = first[0] - origin[0],
            y = first[1] - origin[1],
            z = first[2] - origin[2];
        const u = second[0] - origin[0],
            v = second[1] - origin[1],
            w = second[2] - origin[2];
        const nx = y * w - z * v,
            ny = z * u - x * w,
            nz = x * v - y * u,
            length = Math.hypot(nx, ny, nz);
        if (!length) return [0, 0, 0, 0];
        return [
            nx / length,
            ny / length,
            nz / length,
            Math.atan2(length, x * u + y * v + z * w),
        ];
    }

    for (let i = 0; i < corners.length; i += 3) {
        const base = i - (i % 6);
        // Parametric cells are quads. Their rendering diagonal is never a crease.
        // At a twisted corner the normal is perpendicular to the two grid edges.
        for (let k = i; k < i + 3; k++) {
            const p = points[corners[k]];
            const tri = cornerAt(
                p,
                points[corners[next(k)]],
                points[corners[next(next(k))]],
            );
            let normal = tri;
            if (rows) {
                const corner = [0, 1, 2, 0, 2, 3][k - base],
                    order = [0, 1, 2, 5];
                const q = cornerAt(
                    p,
                    points[corners[base + order[(corner + 1) % 4]]],
                    points[corners[base + order[(corner + 3) % 4]]],
                );
                if (q[3]) normal = q;
            }
            if (skin && 3 * k < skin.length)
                cornerNormals.set(skin.subarray(3 * k, 3 * k + 3), 3 * k);
            else cornerNormals.set(normal.slice(0, 3), k * 3);
            angles[k] = tri[3];
            parent[k] = k;
        }
        for (let k = i; k < i + 3; k++) {
            const end = next(k),
                p = corners[k],
                q = corners[end];
            if (p === q || !angles[k]) continue;
            const key = Math.min(p, q) * points.length + Math.max(p, q),
                previous = smoothEdges.get(key);
            if (previous === undefined) {
                smoothEdges.set(key, k);
                continue;
            }
            smoothEdges.delete(key);
            if (corners[previous] === p) continue;

            function join(a: number, b: number) {
                const j = 3 * a,
                    h = 3 * b;
                const cosine =
                    cornerNormals[j] * cornerNormals[h] +
                    cornerNormals[j + 1] * cornerNormals[h + 1] +
                    cornerNormals[j + 2] * cornerNormals[h + 2];
                if (skin && j < skin.length !== h < skin.length) return;
                if (cosine >= smoothCosine) parent[root(a)] = root(b);
            }

            join(k, next(previous));
            join(end, previous);
        }
    }
    const indices = new Uint32Array(corners.length),
        groups = new Int32Array(corners.length).fill(-1);
    const values = [];
    for (let i = 0; i < corners.length; i++) {
        const r = root(i),
            f = 3 * i;
        let g = groups[r];
        if (g < 0) {
            g = groups[r] = values.length / 6;
            values.push(...points[corners[i]], 0, 0, 0);
        }
        indices[i] = g;
        const k = 6 * g + 3;
        for (let axis = 0; axis < 3; axis++)
            values[k + axis] += cornerNormals[f + axis] * angles[i];
    }
    for (let i = 3; i < values.length; i += 6) {
        const l = Math.hypot(values[i], values[i + 1], values[i + 2]) || 1;
        values[i] /= l;
        values[i + 1] /= l;
        values[i + 2] /= l;
    }
    return {
        vertices: new Float32Array(values),
        indices,
        wire: rows ? Uint32Array.from(wire, (i) => indices[i]) : null,
    };
}
