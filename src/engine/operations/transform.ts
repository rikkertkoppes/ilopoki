import type { Transform, Vector } from '../types';

export function transform(point: Vector, node: Transform): Vector {
    const [a, b, c] = node.r.map((v) => (v * Math.PI) / 180);
    let [x, y, z] = point;
    [y, z] = [
        y * Math.cos(a) - z * Math.sin(a),
        y * Math.sin(a) + z * Math.cos(a),
    ];
    [x, z] = [
        x * Math.cos(b) + z * Math.sin(b),
        -x * Math.sin(b) + z * Math.cos(b),
    ];
    return [
        x * Math.cos(c) - y * Math.sin(c) + node.t[0],
        x * Math.sin(c) + y * Math.cos(c) + node.t[1],
        z + node.t[2],
    ];
}

export function place(point: Vector, node: Transform): Vector {
    return (node.basis ?? []).reduce(transform, transform(point, node));
}
