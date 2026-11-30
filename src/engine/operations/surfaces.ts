import type { GeometryNode, Vector } from '../types';
import { place } from './transform';

export function loft(n: GeometryNode, points: Vector[], v: number): Vector {
    const last = points.length - 1;
    if (last < 0) throw Error('Loft needs profiles.');
    if (!last) return place(points[0], n);
    const f = Math.max(0, Math.min(1, v)) * last,
        i = Math.min(last - 1, Math.floor(f)),
        t = f - i;
    const a = points[Math.max(0, i - 1)],
        b = points[i],
        c = points[i + 1],
        d = points[Math.min(last, i + 2)];
    return place(
        b.map((value, k) =>
            n.interpolate === 'linear'
                ? value + (c[k] - value) * t
                : value +
                  0.5 *
                      t *
                      (c[k] -
                          a[k] +
                          t *
                              (2 * a[k] -
                                  5 * value +
                                  4 * c[k] -
                                  d[k] +
                                  t * (3 * value - a[k] - 3 * c[k] + d[k]))),
        ),
        n,
    );
}

export function lathe(
    n: GeometryNode,
    section: Vector,
    profile: Vector,
): Vector {
    const [x, y, z] = section,
        [a, b, h] = profile;
    return place(
        [
            (a * x - b * y) / n.referenceRadius,
            (b * x + a * y) / n.referenceRadius,
            h + z,
        ],
        n,
    );
}
