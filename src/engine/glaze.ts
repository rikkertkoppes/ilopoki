import type { GeometryNode } from './types';

export const defaultGlazeColor = '#377c78';

export function geometryKey(node: GeometryNode, omitShell = false) {
    return JSON.stringify(node, (key, value) => {
        if (key === 'glaze' || key === 'glazeColor') return undefined;
        if (omitShell && ['thickness', 'closeBottom', 'closeTop'].includes(key))
            return undefined;
        return value;
    });
}

export function loftMaterial(node: GeometryNode) {
    if (node?.type !== 'loft' || !node.glaze) return {};
    const hex = node.glazeColor ?? defaultGlazeColor;
    return {
        glazed: true,
        color: [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255),
    };
}
