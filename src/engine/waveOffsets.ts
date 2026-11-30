import { createNode } from './nodes';
import type { GeometryNode, NodeType } from './types';

// In older projects a wave could add a DC offset to its scalar output.
// Within a polar radius expression these constant terms can move to the
// polar node. Elsewhere keep the original scalar value with an explicit sum.
export function migrateWaveOffsets(
    roots: GeometryNode[],
    references: GeometryNode[] = [],
) {
    let nextId = 0;
    const numbers = new Map();

    function scan(node: GeometryNode) {
        nextId = Math.max(nextId, node.id);
        numbers.set(
            node.type,
            Math.max(numbers.get(node.type) ?? 0, node.number ?? 1),
        );
        node.children.forEach(scan);
    }

    roots.forEach(scan);
    references.forEach(scan);

    function make(type: NodeType, fields: Partial<GeometryNode>) {
        const number = (numbers.get(type) ?? 0) + 1;
        numbers.set(type, number);
        return createNode(type, ++nextId, { number, ...fields });
    }

    const wave = (n: GeometryNode) =>
        n.type === 'sine' || n.type === 'triangular';

    function takeOffset(node: GeometryNode): number {
        if (wave(node)) {
            const value = node.offset ?? 0;
            node.offset = 0;
            return value;
        }
        if (node.type !== 'sum' && node.type !== 'difference') return 0;
        return node.children.reduce((value, child, i) => {
            const part = takeOffset(child);
            return node.type === 'difference' && i > 0
                ? value - part
                : value + part;
        }, 0);
    }

    function migrate(node: GeometryNode): GeometryNode {
        if (node.type === 'sine' && node.frequency === undefined) {
            node.frequency = Math.max(
                1,
                Math.round(1 / (node.period ?? node.wavelength ?? 1)),
            );
            delete node.period;
            delete node.wavelength;
        }
        if (node.type === 'polar' && node.children.length) {
            const offset = takeOffset(node.children[0]);
            if (offset) node.offset = (node.offset ?? 0) + offset;
        }
        if (wave(node)) {
            const value = takeOffset(node);
            if (value)
                return make('sum', {
                    children: [node, make('const', { value })],
                });
        }
        for (let i = 0; i < node.children.length; i++)
            node.children[i] = migrate(node.children[i]);
        return node;
    }

    for (let i = 0; i < roots.length; i++) roots[i] = migrate(roots[i]);
    return roots;
}
