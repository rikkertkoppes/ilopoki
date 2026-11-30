import type { MeshData, Vector } from '../types';

// STL stores triangles only. Skip zero-area faces at collapsed profile rings.
export function binarySTL(meshes: MeshData[]): ArrayBuffer | null {
    const maximum = meshes.reduce(
        (sum, m) =>
            sum +
            (m.triangles
                ? m.triangles.length
                : m.rows
                  ? 2 * (m.rows.length - 1) * m.rows[0].length
                  : 0),
        0,
    );
    const buffer = new ArrayBuffer(84 + 50 * maximum),
        view = new DataView(buffer);
    let count = 0;

    function facet(a: Vector, b: Vector, c: Vector) {
        const x = b[0] - a[0],
            y = b[1] - a[1],
            z = b[2] - a[2],
            i = c[0] - a[0],
            j = c[1] - a[1],
            k = c[2] - a[2];
        const nx = y * k - z * j,
            ny = z * i - x * k,
            nz = x * j - y * i,
            length = Math.hypot(nx, ny, nz);
        if (!length) return;
        let offset = 84 + 50 * count++;
        for (const v of [
            nx / length,
            ny / length,
            nz / length,
            ...a,
            ...b,
            ...c,
        ]) {
            view.setFloat32(offset, v, true);
            offset += 4;
        }
    }

    for (const { rows, triangles } of meshes) {
        if (triangles) {
            for (const [a, b, c] of triangles) facet(a, b, c);
            continue;
        }
        if (!rows) continue;
        for (let j = 1; j < rows.length; j++) {
            const lower = rows[j - 1],
                upper = rows[j];
            for (let i = 0; i < lower.length; i++) {
                const k = (i + 1) % lower.length;
                facet(lower[i], lower[k], upper[k]);
                facet(lower[i], upper[k], upper[i]);
            }
        }
    }
    view.setUint32(80, count, true);
    return count ? buffer.slice(0, 84 + 50 * count) : null;
}
