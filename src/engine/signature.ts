import type { GeometryNode, ShapeKind } from './types';

export const cloneKinds = new WeakMap<GeometryNode, ShapeKind>();

export function signature(node: GeometryNode): ShapeKind {
    switch (node.type) {
        case 'union':
            return 'Mesh surface';
        case 'clone':
            return cloneKinds.get(node) ?? null;
        case 'const':
            return Array.isArray(node.value)
                ? `Tuple[${node.value.length}]`
                : 'Scalar';
        case 'sine':
        case 'triangular':
            return 'Scalar';
        case 'planar':
        case 'polar':
        case 'circle':
        case 'ellipse':
        case 'polygon':
            return 'Curve';
        case 'loft':
        case 'lathe':
            return 'Surface';
        default:
            return node.children.length
                ? signature(node.children[0])
                : (node.inputKind ?? null);
    }
}

export function argumentError(type: string, args: GeometryNode[]): string {
    const kinds = args.map(signature);
    if (
        type === 'union' &&
        (args.length > 2 ||
            kinds.some((k) => k !== 'Surface' && k !== 'Mesh surface'))
    )
        return 'Union takes two surfaces.';
    if (kinds.includes('Mesh surface') && type !== 'union')
        return 'A mesh surface can only be used in another union.';
    if (
        type === 'lathe' &&
        (args.length > 2 || kinds.some((k) => k !== 'Curve'))
    )
        return 'Select a section curve first, then a profile curve.';
    if (
        ['polar', 'planar'].includes(type) &&
        (args.length !== 1 || kinds[0] !== 'Scalar')
    )
        return 'Select one scalar function.';
    if (
        type === 'loft' &&
        (args.length < 2 || kinds.some((k) => k !== 'Curve'))
    )
        return 'Select two or more curves in loft order.';
    if (
        ['sum', 'difference'].includes(type) &&
        (!args.length || !kinds[0] || kinds.some((k) => k !== kinds[0]))
    )
        return 'Select arguments with matching input and output shapes.';
    return '';
}
