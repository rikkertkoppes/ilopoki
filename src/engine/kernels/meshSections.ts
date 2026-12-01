import type { Rows, Triangles, Vector } from '../types';

export class MoldMeshingError extends Error {}

/** Sample a mesh's radial exterior without bridging gaps or disconnected sections. */
export function meshSections(triangles: Triangles): Rows {
    if (!triangles.length) throw Error('The union has no exterior mesh.');
    const points = triangles.flat();
    const low = points.reduce((value, p) => Math.min(value, p[2]), Infinity);
    const high = points.reduce((value, p) => Math.max(value, p[2]), -Infinity);
    const span = high - low;
    if (span < 1e-5) throw Error('The union needs a nonzero height.');
    const tolerance = Math.max(1e-7, span * 1e-7);
    const foot = points.filter((p) => Math.abs(p[2] - low) < tolerance);
    const center = [0, 1].map(
        (axis) =>
            (Math.min(...foot.map((p) => p[axis])) +
                Math.max(...foot.map((p) => p[axis]))) /
            2,
    );
    const levels = new Set<number>([low, high]);
    // Include mesh breakpoints and regular samples so narrow transitions survive.
    for (const p of points)
        levels.add(
            (Math.round(((p[2] - low) / span) * 10000) / 10000) * span + low,
        );
    for (let i = 1; i < 64; i++) levels.add(low + (span * i) / 64);
    const heights = [...levels]
        .filter((z) => z >= low && z <= high)
        .sort((a, b) => a - b);
    if (heights.length > 2048)
        throw Error(
            'The union has too many height transitions for radial molds. Simplify the geometry.',
        );
    const faces = triangles.map((vertices) => ({
        vertices,
        min: Math.min(...vertices.map((p) => p[2])),
        max: Math.max(...vertices.map((p) => p[2])),
    }));
    return heights.map((height) => {
        const z = Math.max(
            low + tolerance,
            Math.min(high - tolerance, height + tolerance * 0.1),
        );
        const segments: [Vector, Vector][] = [];
        for (const { vertices, min, max } of faces) {
            if (z <= min || z >= max) continue;
            const hits: Vector[] = [];
            for (let i = 0; i < 3; i++) {
                const a = vertices[i],
                    b = vertices[(i + 1) % 3];
                if ((a[2] <= z && b[2] > z) || (b[2] <= z && a[2] > z)) {
                    const t = (z - a[2]) / (b[2] - a[2]);
                    hits.push([
                        a[0] + t * (b[0] - a[0]) - center[0],
                        a[1] + t * (b[1] - a[1]) - center[1],
                        z,
                    ]);
                }
            }
            if (hits.length === 2) segments.push([hits[0], hits[1]]);
        }
        return Array.from({ length: 128 }, (_, i) => {
            const angle = (2 * Math.PI * i) / 128,
                dx = Math.cos(angle),
                dy = Math.sin(angle);
            const distances: number[] = [];
            for (const [a, b] of segments) {
                const ex = b[0] - a[0],
                    ey = b[1] - a[1];
                const denominator = dx * ey - dy * ex;
                if (Math.abs(denominator) < 1e-12) continue;
                const distance = (a[0] * ey - a[1] * ex) / denominator;
                const along = (a[0] * dy - a[1] * dx) / denominator;
                if (distance > tolerance && along >= -1e-8 && along <= 1 + 1e-8)
                    distances.push(distance);
            }
            distances.sort((a, b) => a - b);
            const unique = distances.filter(
                (v, j) => !j || v - distances[j - 1] > tolerance * 10,
            );
            if (unique.length !== 1)
                throw new MoldMeshingError(
                    `The current cavity mesher cannot represent this union at height ${height.toFixed(2)} mm: each height must have one continuous exterior around the base center. This is a mesh representation limit, not a pull-direction failure.`,
                );
            return [
                center[0] + dx * unique[0],
                center[1] + dy * unique[0],
                height,
            ];
        });
    });
}
