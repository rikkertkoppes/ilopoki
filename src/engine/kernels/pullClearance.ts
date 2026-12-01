import type { Rows, Triangles, Vector } from '../types';
import { cross, dot, sub } from './ceramic';

type Point = [number, number, number];
type Face = { points: Point[]; bounds: number[]; area: number };
type Index = { bounds: number[]; faces?: Face[]; left?: Index; right?: Index };

function turn(a: Point, b: Point, c: Point) {
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function bounds(faces: Face[]) {
    return faces.reduce(
        (box, face) => [
            Math.min(box[0], face.bounds[0]),
            Math.min(box[1], face.bounds[1]),
            Math.max(box[2], face.bounds[2]),
            Math.max(box[3], face.bounds[3]),
        ],
        [Infinity, Infinity, -Infinity, -Infinity],
    );
}

function index(faces: Face[]): Index {
    const box = bounds(faces);
    if (faces.length <= 8) return { bounds: box, faces };
    const axis = box[2] - box[0] > box[3] - box[1] ? 0 : 1;
    faces.sort(
        (a, b) =>
            a.bounds[axis] +
            a.bounds[axis + 2] -
            b.bounds[axis] -
            b.bounds[axis + 2],
    );
    const middle = faces.length >> 1;
    return {
        bounds: box,
        left: index(faces.slice(0, middle)),
        right: index(faces.slice(middle)),
    };
}

function overlaps(a: number[], b: number[], epsilon: number) {
    return (
        a[0] < b[2] - epsilon &&
        a[2] > b[0] + epsilon &&
        a[1] < b[3] - epsilon &&
        a[3] > b[1] + epsilon
    );
}

function query(
    tree: Index,
    box: number[],
    epsilon: number,
    found: Face[] = [],
) {
    if (!overlaps(tree.bounds, box, epsilon)) return found;
    if (tree.faces)
        found.push(
            ...tree.faces.filter((face) => overlaps(face.bounds, box, epsilon)),
        );
    else {
        if (tree.left) query(tree.left, box, epsilon, found);
        if (tree.right) query(tree.right, box, epsilon, found);
    }
    return found;
}

function depth(face: Face, p: Point) {
    const [a, b, c] = face.points;
    return (
        (turn(p, b, c) * a[2] + turn(a, p, c) * b[2] + turn(a, b, p) * c[2]) /
        face.area
    );
}

/** Intersect projected triangles, retaining all overlap vertices (not sampled rays). */
function intersection(a: Face, b: Face): Point[] {
    let polygon = a.points;
    for (let i = 0; i < 3 && polygon.length; i++) {
        const edgeA = b.points[i],
            edgeB = b.points[(i + 1) % 3];
        const output: Point[] = [];
        for (let j = 0; j < polygon.length; j++) {
            const p = polygon[j],
                q = polygon[(j + 1) % polygon.length];
            const dp = turn(edgeA, edgeB, p),
                dq = turn(edgeA, edgeB, q);
            if (dp >= 0) output.push(p);
            if ((dp < 0 && dq > 0) || (dp > 0 && dq < 0)) {
                const t = dp / (dp - dq);
                output.push([
                    p[0] + (q[0] - p[0]) * t,
                    p[1] + (q[1] - p[1]) * t,
                    0,
                ]);
            }
        }
        polygon = output;
    }
    return polygon;
}

export type PullClearance =
    { clear: true } | { clear: false; reason: 'backFacing' | 'occluded' };

/** A ray from the cavity outward must not hit another model surface ahead.
 * Projection overlap checks the continuum of rays over each triangle, including
 * narrow blockers missed by vertex/centroid sampling. Shared edges and tangent
 * triangles have zero projected area; coincident hits are one contact.
 */
export function checkPullDirection(
    cavity: Triangles,
    model: Triangles,
    direction: Vector,
): PullClearance {
    const length = Math.hypot(...direction);
    if (!Number.isFinite(length) || length < 1e-12)
        throw Error('Choose a finite, nonzero pull direction.');
    const pull = direction.map((v) => v / length);
    const origin = model[0]?.[0] ?? [0, 0, 0];
    const extent = model.reduce(
        (max, triangle) =>
            Math.max(
                max,
                ...triangle.map((p) => Math.hypot(...sub(p, origin))),
            ),
        1,
    );
    const epsilon = extent * 1e-9;
    for (const [a, b, c] of cavity) {
        const normal = cross(sub(b, a), sub(c, a));
        if (
            Math.hypot(...normal) <=
            epsilon *
                Math.max(Math.hypot(...sub(b, a)), Math.hypot(...sub(c, a)))
        )
            continue;
        if (dot(normal, pull) < -1e-9 * Math.hypot(...normal))
            return { clear: false, reason: 'backFacing' };
    }
    const seed = Math.abs(pull[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    const perpendicular = cross(seed, pull);
    const u = perpendicular.map((v) => v / Math.hypot(...perpendicular));
    const v = cross(pull, u);

    function project(triangle: Vector[]): Face | null {
        const points: Point[] = triangle.map((p) => {
            const relative = sub(p, origin);
            return [dot(relative, u), dot(relative, v), dot(relative, pull)];
        });
        let area = turn(points[0], points[1], points[2]);
        if (
            Math.abs(area) <=
            epsilon *
                Math.max(
                    ...points.map((p, i) =>
                        Math.hypot(
                            p[0] - points[(i + 1) % 3][0],
                            p[1] - points[(i + 1) % 3][1],
                        ),
                    ),
                )
        )
            return null;
        if (area < 0) {
            points.reverse();
            area = -area;
        }
        return {
            points,
            area,
            bounds: [
                Math.min(...points.map((p) => p[0])),
                Math.min(...points.map((p) => p[1])),
                Math.max(...points.map((p) => p[0])),
                Math.max(...points.map((p) => p[1])),
            ],
        };
    }

    const tree = index(
        model.map(project).filter((face): face is Face => face !== null),
    );
    for (const triangle of cavity) {
        const face = project(triangle);
        if (!face) continue;
        for (const other of query(tree, face.bounds, epsilon)) {
            const polygon = intersection(face, other);
            const area = polygon
                .slice(1, -1)
                .reduce(
                    (sum, p, i) =>
                        sum + Math.abs(turn(polygon[0], p, polygon[i + 2])),
                    0,
                );
            if (
                area <=
                epsilon *
                    polygon.reduce(
                        (sum, p, i) =>
                            sum +
                            Math.hypot(
                                p[0] - polygon[(i + 1) % polygon.length][0],
                                p[1] - polygon[(i + 1) % polygon.length][1],
                            ),
                        0,
                    )
            )
                continue;
            if (polygon.some((p) => depth(other, p) - depth(face, p) > epsilon))
                return { clear: false, reason: 'occluded' };
        }
    }
    return { clear: true };
}

export function surfaceTriangles(rows: Rows): Triangles {
    const triangles: Triangles = [];
    for (let j = 1; j < rows.length; j++)
        for (let i = 0; i < rows[j].length; i++) {
            const k = (i + 1) % rows[j].length;
            triangles.push(
                [rows[j - 1][i], rows[j - 1][k], rows[j][k]],
                [rows[j - 1][i], rows[j][k], rows[j][i]],
            );
        }
    return triangles;
}

export function sectorTriangles(
    mesh: Triangles,
    center: Vector,
    start: number,
    step: number,
): Triangles {
    const normals = [
        [-Math.sin(start), Math.cos(start), 0],
        [Math.sin(start + step), -Math.cos(start + step), 0],
    ];
    const result: Triangles = [];
    for (const triangle of mesh) {
        let polygon = triangle;
        for (const normal of normals) {
            const output: Vector[] = [];
            for (let i = 0; i < polygon.length; i++) {
                const a = polygon[i],
                    b = polygon[(i + 1) % polygon.length];
                const da = dot(sub(a, center), normal),
                    db = dot(sub(b, center), normal);
                if (da >= 0) output.push(a);
                if ((da < 0 && db > 0) || (da > 0 && db < 0))
                    output.push(
                        a.map(
                            (value, k) =>
                                value + ((b[k] - value) * da) / (da - db),
                        ),
                    );
            }
            polygon = output;
        }
        for (let i = 1; i + 1 < polygon.length; i++)
            result.push([polygon[0], polygon[i], polygon[i + 1]]);
    }
    return result;
}

export function checkRadialSplit(
    mesh: Triangles,
    center: Vector,
    count: number,
    phase = 0,
) {
    if (!Number.isInteger(count) || count < 2 || count > 12)
        throw Error('Choose 2–12 radial pieces.');
    const step = (2 * Math.PI) / count;
    for (let i = 0; i < count; i++) {
        const start = phase + i * step;
        const cavity = sectorTriangles(mesh, center, start, step);
        const result = checkPullDirection(cavity, mesh, [
            Math.cos(start + step / 2),
            Math.sin(start + step / 2),
            0,
        ]);
        if (!result.clear) return { ...result, sector: i };
    }
    return { clear: true } as const;
}
