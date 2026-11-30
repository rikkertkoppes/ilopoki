import type { Vector } from '../types';
import { boredFace, socketPositions } from './linerKeys';
import type { VaseCut } from './moldMesh';
import { flip, mapped, planar } from './moldMesh';

// The gluing surface follows the original lip, including tilted profiles.
// Both prints share its triangles and its two bore rims exactly.
export function reservoirJoint(
    cut: VaseCut,
    axisLow: Vector,
    axisHigh: Vector,
    axisZ: number,
    landing: Vector[],
    depth: number,
    seams: { normal: Vector }[],
) {
    const [cx, cy, high] = axisHigh,
        axis = [cx, cy, axisZ],
        lip = cut.lip;

    const flat = (p: Vector) => [p[0], p[1], high],
        flatLip = lip.map(flat);

    const minZ = Math.min(axisZ, ...lip.map((p) => p[2]));
    const bottom = minZ - Math.min(depth, (minZ - axisLow[2]) / 3);
    const holes = socketPositions(
        axisHigh,
        flatLip,
        landing,
        high - bottom,
        1,
        cut.body,
    );

    const rimZ = (x: number, y: number) => {
        const dx = x - cx,
            dy = y - cy;
        if (Math.hypot(dx, dy) < 1e-8) return axisZ;
        for (let i = 1; i < lip.length; i++) {
            const a = lip[i - 1],
                b = lip[i],
                ax = a[0] - cx,
                ay = a[1] - cy,
                bx = b[0] - cx,
                by = b[1] - cy;
            const det = ax * by - bx * ay;
            if (det <= 1e-12) continue;
            const u = (dx * by - dy * bx) / det,
                v = (ax * dy - ay * dx) / det;
            if (u >= -1e-8 && v >= -1e-8)
                return axisZ + u * (a[2] - axisZ) + v * (b[2] - axisZ);
        }
        throw Error('Cannot locate the reservoir joint inside the rim.');
    };

    const lift = ([x, y]: Vector) => [x, y, rimZ(x, y)];

    const glue = mapped(boredFace([axisHigh, ...flatLip], holes), lift);
    const bodyClosure = [...glue],
        reservoir = [
            ...cut.reservoir,
            ...flip(glue),
            ...boredFace([axisHigh, ...cut.rim], holes),
        ];
    for (const { center, ring } of holes) {
        const middle = ring.map(lift),
            end = ring.map(([x, y]) => [x, y, bottom]),
            c = [center[0], center[1], bottom];
        for (let i = 0; i < ring.length; i++) {
            const j = (i + 1) % ring.length;
            reservoir.push(
                [ring[i], ring[j], middle[j]],
                [ring[i], middle[j], middle[i]],
            );
            bodyClosure.push(
                [middle[i], middle[j], end[j]],
                [middle[i], end[j], end[i]],
                [c, end[i], end[j]],
            );
        }
    }
    for (let i = 0; i < 2; i++) {
        const j = i ? lip.length - 1 : 0,
            n = seams[i].normal;
        bodyClosure.push(...planar([axisLow, ...cut.bodySides[i], axis], n));
        reservoir.push(
            ...planar(
                [
                    axis,
                    lip[j],
                    cut.shoulder[i ? cut.shoulder.length - 1 : 0],
                    cut.rim[i ? cut.rim.length - 1 : 0],
                    axisHigh,
                ],
                n,
            ),
        );
    }
    return { bodyClosure, reservoir, holes };
}
