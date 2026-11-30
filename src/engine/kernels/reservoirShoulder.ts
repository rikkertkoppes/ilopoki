import type { Vector } from '../types';

// Each strip lies on z = f(q), where q is perpendicular to the pull in XY.
// Its plaster contact face can therefore slide along the pull without climbing.
export function reservoirShoulder(
    lip: Vector[],
    cx: number,
    cy: number,
    mid: number,
) {
    const outer = lip.map(([x, y, z]) => {
        const r = Math.hypot(x - cx, y - cy);
        return [x + (5 * (x - cx)) / r, y + (5 * (y - cy)) / r, z];
    });
    const faces = [];
    if (lip.every((p) => Math.abs(p[2] - lip[0][2]) < 1e-9)) {
        for (let j = 1; j < lip.length; j++)
            faces.push(
                [lip[j - 1], lip[j], outer[j]],
                [lip[j - 1], outer[j], outer[j - 1]],
            );
        return { shoulder: outer, faces };
    }

    const q = (p: Vector) =>
        -(p[0] - cx) * Math.sin(mid) + (p[1] - cy) * Math.cos(mid);

    const innerQ = lip.map(q),
        outerQ = outer.map(q),
        eps = 1e-8;
    if (
        [innerQ, outerQ].some((values) =>
            values.some((v, i) => i && v < values[i - 1] - eps),
        )
    )
        return null;
    const shoulder = [];
    let i = 0;

    function height(v: number) {
        while (i + 1 < lip.length && innerQ[i + 1] < v - eps) i++;
        if (v <= innerQ[0]) return lip[0][2];
        if (i + 1 === lip.length) return lip[i][2];
        const t = Math.min(
            1,
            Math.max(0, (v - innerQ[i]) / (innerQ[i + 1] - innerQ[i] || 1)),
        );
        return lip[i][2] + t * (lip[i + 1][2] - lip[i][2]);
    }

    // Add an outer vertex opposite every inner vertex; retain all original outer
    // corners so the five-millimetre outline and its vertical wall stay exact.
    let split = 0;
    for (let j = 0; j < outer.length; j++) {
        const p = outer[j],
            v = outerQ[j];
        if (j) {
            const a = outer[j - 1],
                u = outerQ[j - 1];
            while (split < innerQ.length && innerQ[split] < v - eps) {
                const s = innerQ[split++];
                if (
                    s <= u + eps ||
                    Math.abs(q(shoulder[shoulder.length - 1]) - s) < eps
                )
                    continue;
                const t = (s - u) / (v - u);
                shoulder.push([
                    a[0] + t * (p[0] - a[0]),
                    a[1] + t * (p[1] - a[1]),
                    height(s),
                ]);
            }
        }
        shoulder.push([p[0], p[1], height(v)]);
    }
    // Triangulate the two monotone chains without splitting the vase's rim edges.
    let a = 0,
        b = 0;
    while (a + 1 < lip.length || b + 1 < shoulder.length) {
        if (
            a + 1 < lip.length &&
            (b + 1 === shoulder.length ||
                innerQ[a + 1] <= q(shoulder[b + 1]) + eps)
        ) {
            faces.push([lip[a], lip[a + 1], shoulder[b]]);
            a++;
        } else {
            faces.push([lip[a], shoulder[b + 1], shoulder[b]]);
            b++;
        }
    }
    return { shoulder, faces };
}
