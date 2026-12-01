import { type Evaluator, type Value, combine } from './operations/arithmetic';
import { circle, ellipse, planar, polar, polygon } from './operations/curves';
import { lathe, loft } from './operations/surfaces';
import { place } from './operations/transform';
import { signature } from './signature';
import type { GeometryNode, Vector } from './types';

export { signature, argumentError, cloneKinds } from './signature';
export { place, transform } from './operations/transform';
export { circle } from './operations/curves';

function vector(value: Value): Vector {
    if (!Array.isArray(value)) throw Error('Expected a curve or surface.');
    return value;
}

export function compile(node: GeometryNode): Evaluator {
    const args = node.children.map(compile);
    switch (node.type) {
        case 'const':
            return () => node.value;
        case 'sine':
            return (u) =>
                node.amplitude * Math.sin(2 * Math.PI * u * node.frequency);
        case 'triangular':
            return (u) => {
                const t = u * node.frequency + 0.25;
                return (
                    node.amplitude * (1 - 4 * Math.abs(t - Math.floor(t) - 0.5))
                );
            };
        case 'circle':
            return (u) => circle(node, u);
        case 'ellipse':
            return (u) => ellipse(node, u);
        case 'polygon':
            return (u) => polygon(node, u);
        case 'planar':
        case 'polar':
            return (u) =>
                (node.type === 'planar' ? planar : polar)(
                    node,
                    (t) => {
                        if (!args[0]) throw Error('Choose a scalar argument.');
                        const value = args[0](t);
                        if (typeof value !== 'number')
                            throw Error('Choose a scalar function.');
                        return value;
                    },
                    u,
                );
        case 'lathe':
            return (u, v = 0) =>
                lathe(node, vector(args[0](u)), vector(args[1](v)));
        case 'loft': {
            let previous: number | undefined, points: Vector[];
            return (u, v = 0) => {
                if (u !== previous || !points) {
                    points = args.map((f) => vector(f(u)));
                    previous = u;
                }
                return loft(node, points, v);
            };
        }
        case 'sum':
        case 'difference':
            return (u, v) => {
                const value = combine(
                    node.type as 'sum' | 'difference',
                    args.map((f) => f(u, v)),
                );
                return ['Curve', 'Surface'].includes(signature(node) ?? '')
                    ? place(vector(value), node)
                    : value;
            };
        default:
            throw Error(
                'Cannot evaluate ' + node.type + ' as a parametric function.',
            );
    }
}
