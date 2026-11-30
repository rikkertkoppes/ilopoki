import type { ShadedGeometry } from '../../engine/kernels/surfaceShading';
import { shadedGeometry } from '../../engine/kernels/surfaceShading';
import type { Rows, Triangles } from '../../engine/types';
import type { Face, RenderMesh } from '../types';

const cache = new WeakMap<Rows | Triangles, ShadedGeometry>();

// On devices without WebGL, interpolate the same vertex lighting in screen space.
export function canvasFaces(
    ctx: CanvasRenderingContext2D,
    item: RenderMesh,
    project: (p: number[]) => number[],
    sx: number,
    sy: number,
    se: number,
    ce: number,
): Face[] {
    const key = item.rows ?? item.triangles;
    if (!key) return [];
    let data = cache.get(key);
    if (!data) {
        data = shadedGeometry(item.rows, item.triangles);
        cache.set(key, data);
    }
    const { vertices, indices } = data,
        offset = item.offset ?? [0, 0, 0],
        tint = item.color ?? [0.757, 0.478, 0.329];
    const q = [],
        light: number[] = [],
        shine: number[] = [];

    const css = (l: number) =>
        'rgb(' +
        tint
            .map((c) =>
                Math.round(255 * (l <= 1 ? c * l : c + (1 - c) * (l - 1))),
            )
            .join(',') +
        ')';

    for (let i = 0; i < vertices.length; i += 6) {
        q.push(
            project([
                vertices[i] + offset[0],
                vertices[i + 1] + offset[1],
                vertices[i + 2] + offset[2],
            ]),
        );
        if (item.glazed) {
            const x = vertices[i + 3],
                y = vertices[i + 4],
                z = vertices[i + 5];
            const nx = x * sx + y * sy,
                ny = (x * sy - y * sx) * se + z * ce,
                nz = (-x * sy + y * sx) * ce + z * se;
            const rx = 2 * nx * nz,
                ry = 2 * ny * nz,
                rz = 2 * nz * nz - 1;

            const strip = (x: number, y: number, w: number, h: number) =>
                Math.exp(-(((rx - x) * w) ** 2 + ((ry - y) * h) ** 2));

            shine.push(
                Math.min(
                    0.97,
                    0.13 * (1 - Math.min(1, Math.abs(nz))) ** 4 +
                        Math.max(0, Math.min(1, rz / 0.4)) *
                            (strip(-0.52, 0.28, 6.5, 1.7) +
                                0.65 * strip(0.67, 0.18, 9, 2.4)),
                ),
            );
        }
        light.push(
            (-0.58 * sx - 0.62 * sy) * vertices[i + 3] +
                (-0.58 * sy + 0.62 * sx) * vertices[i + 4] +
                0.52 * vertices[i + 5],
        );
    }
    const faces = [];
    for (let i = 0; i < indices.length; i += 3) {
        const a = indices[i],
            b = indices[i + 1],
            c = indices[i + 2],
            p = q[a],
            r = q[b],
            s = q[c];
        const x = r[0] - p[0],
            y = r[1] - p[1],
            u = s[0] - p[0],
            v = s[1] - p[1],
            area = x * v - y * u;
        if (Math.abs(area) < 0.00001) continue;
        const base = area > 0 ? 0.84 : 0.48,
            scale = area > 0 ? 0.23 : 0.12;

        const intensity = (k: number) =>
            item.glazed
                ? 0.48 + 0.49 * Math.max(0, light[k]) + shine[k]
                : base + scale * light[k];

        const l = intensity(a),
            m = intensity(b),
            n = intensity(c);
        const low = Math.min(l, m, n),
            high = Math.max(l, m, n);
        let col: string | CanvasGradient = css(l);
        if (high - low > 0.0001) {
            const gx = ((m - l) * v - (n - l) * y) / area,
                gy = (x * (n - l) - u * (m - l)) / area;
            const g2 = gx * gx + gy * gy;

            const at = (t: number): [number, number] => [
                p[0] + (gx * (t - l)) / g2,
                p[1] + (gy * (t - l)) / g2,
            ];

            col = ctx.createLinearGradient(...at(low), ...at(high));
            col.addColorStop(0, css(low));
            if (low < 1 && high > 1)
                col.addColorStop((1 - low) / (high - low), css(1));
            col.addColorStop(1, css(high));
        }
        faces.push({
            q: [p, r, s],
            z: (p[2] + r[2] + s[2]) / 3,
            col,
            id: item.id,
            selected: item.selected,
        });
    }
    return faces;
}
