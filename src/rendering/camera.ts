import type { DisplayMesh, Vector } from '@/engine';

export type CameraView = ReturnType<typeof camera>;

// Camera coordinates use CSS pixels in both renderers. Depth increases toward the viewer.
export function camera(
    width: number,
    height: number,
    az: number,
    el: number,
    span: number,
    zoom: number,
    focus: Vector,
    pan: Vector,
) {
    const sx = Math.cos(az),
        sy = Math.sin(az),
        se = Math.sin(el),
        ce = Math.cos(el);
    const s =
        (Math.max(0.01, Math.min((height - 82) * 0.82, width * 0.75)) / span) *
        zoom;
    const center = [width / 2, height * 0.47],
        ox = center[0] + pan[0],
        oy = center[1] + pan[1];

    function project(p: Vector) {
        const x = p[0] - focus[0],
            y = p[1] - focus[1],
            z = p[2] - focus[2],
            d = -x * sy + y * sx;
        return [
            ox + (x * sx + y * sy) * s,
            oy + (d * se - z * ce) * s,
            d * ce + z * se,
        ];
    }

    function world(x: number, y: number, depth: number) {
        const right = (x - ox) / s,
            down = (y - oy) / s,
            d = down * se + depth * ce;
        return [
            focus[0] + right * sx - d * sy,
            focus[1] + right * sy + d * sx,
            focus[2] - down * ce + depth * se,
        ];
    }

    return { sx, sy, se, ce, s, center, project, world };
}

export function surfacePoint(
    item: DisplayMesh,
    view: CameraView,
    x: number,
    y: number,
) {
    const { project, world } = view,
        offset = project(item.offset ?? [0, 0, 0]),
        zero = project([0, 0, 0]);
    x -= offset[0] - zero[0];
    y -= offset[1] - zero[1];
    let nearest = -Infinity;

    function triangle(a: Vector, b: Vector, c: Vector) {
        const u = b[0] - a[0],
            v = b[1] - a[1],
            w = c[0] - a[0],
            h = c[1] - a[1],
            det = u * h - v * w;
        if (Math.abs(det) < 1e-10) return;
        const i = ((x - a[0]) * h - (y - a[1]) * w) / det,
            j = (u * (y - a[1]) - v * (x - a[0])) / det;
        if (i >= -1e-8 && j >= -1e-8 && i + j <= 1 + 1e-8)
            nearest = Math.max(
                nearest,
                a[2] + i * (b[2] - a[2]) + j * (c[2] - a[2]),
            );
    }

    if (item.rows) {
        let prev = item.rows[0].map(project);
        for (const row of item.rows.slice(1)) {
            const next = row.map(project);
            for (let i = 0; i < prev.length; i++) {
                const j = (i + 1) % prev.length;
                triangle(prev[i], prev[j], next[j]);
                triangle(prev[i], next[j], next[i]);
            }
            prev = next;
        }
    } else
        for (const [a, b, c] of item.triangles ?? [])
            triangle(project(a), project(b), project(c));
    return Number.isFinite(nearest)
        ? world(
              x + offset[0] - zero[0],
              y + offset[1] - zero[1],
              nearest + offset[2] - zero[2],
          )
        : null;
}

export function curvePoint(
    pts: Vector[],
    view: CameraView,
    x: number,
    y: number,
) {
    let best: Vector | null = null,
        dist = Infinity;
    for (let i = 0; i < pts.length; i++) {
        const a = pts[i],
            b = pts[(i + 1) % pts.length],
            p = view.project(a),
            q = view.project(b),
            dx = q[0] - p[0],
            dy = q[1] - p[1];
        const t = Math.max(
            0,
            Math.min(
                1,
                ((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy || 1),
            ),
        );
        const d = Math.hypot(p[0] + t * dx - x, p[1] + t * dy - y);
        if (d < dist) {
            dist = d;
            best = a.map((v, k) => v + t * (b[k] - v));
        }
    }
    return best;
}
