import type { GeometryNode, Vector } from '../types';
import { place } from './transform';

const turn = (u: number) => u - Math.floor(u);

const phased = (u: number, n: GeometryNode) => turn(u + n.phase);

export function circle(n: GeometryNode, u: number): Vector {
    const a = 2 * Math.PI * (u % 1);
    return place([n.radius * Math.cos(a), n.radius * Math.sin(a), 0], n);
}

export function ellipse(n: GeometryNode, u: number): Vector {
    const a = 2 * Math.PI * phased(u, n);
    return place([n.radiusX * Math.cos(a), n.radiusY * Math.sin(a), 0], n);
}

export function polygon(n: GeometryNode, u: number): Vector {
    const half = Math.PI / n.n,
        halfChord = n.radius * Math.sin(half),
        apothem = n.radius * Math.cos(half),
        angle = 2 * Math.atan(Math.abs(n.bulge));
    const edge = phased(u, n) * n.n,
        i = Math.floor(edge),
        t = 2 * (edge - i) - 1,
        mid = (2 * i + 1) * half,
        c = Math.cos(mid),
        s = Math.sin(mid);
    let along = halfChord * t,
        out = apothem;
    if (angle > 1e-12) {
        along = (halfChord * Math.sin(t * angle)) / Math.sin(angle);
        out +=
            (halfChord *
                n.bulge *
                Math.sin((angle * (1 + t)) / 2) *
                Math.sin((angle * (1 - t)) / 2)) /
            Math.sin(angle / 2) ** 2;
    }
    return place([out * c - along * s, out * s + along * c, 0], n);
}

export function polar(
    n: GeometryNode,
    radius: (u: number) => number,
    u: number,
): Vector {
    const t = phased(u, n),
        a = 2 * Math.PI * t,
        r = radius(t) + n.offset;
    return inPlane(n, r * Math.cos(a), r * Math.sin(a));
}

/** Basis vectors intentionally retain their lengths, allowing scaled graphs. */
function inPlane(n: GeometryNode, a: number, b: number): Vector {
    return place(
        [0, 1, 2].map((i) => a * n.planeU[i] + b * n.planeV[i]),
        n,
    );
}

export function planar(
    n: GeometryNode,
    value: (u: number) => number,
    u: number,
): Vector {
    return inPlane(n, u, value(u) + n.offset);
}
