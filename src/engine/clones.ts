import { cloneKinds, signature } from './compile';
import { ancestors, flatten } from './tree';
import type { GeometryNode } from './types';

// Persistent clones contain only an ID and their own transform. Expand the
// links for sampling, retaining the source's adaptive sampling and wall options.
export function cloneGraph(nodes: GeometryNode[]) {
    const byId = new Map(flatten(nodes).map((n) => [n.id, n]));
    const active = new Set<GeometryNode>(),
        cache = new Map<GeometryNode, GeometryNode | null>();

    function resolve(n: GeometryNode | undefined): GeometryNode | null {
        if (!n || active.has(n)) return null;
        if (cache.has(n)) return cache.get(n) ?? null;
        active.add(n);
        let result: GeometryNode | null = n;
        if (n.type === 'clone') {
            const source = resolve(byId.get(n.referenceId ?? 0));
            if (!source) result = null;
            else if (
                !['part', 'forms', 'plaster', 'cube', 'tea', 'ruler'].includes(
                    source.type,
                )
            ) {
                const sourcePath = ancestors(nodes, n.referenceId ?? 0) ?? [],
                    clonePath = ancestors(nodes, n.id) ?? [];
                let shared = 0;
                while (
                    shared < sourcePath.length &&
                    sourcePath[shared] === clonePath[shared]
                )
                    shared++;
                const inherited = sourcePath
                    .slice(shared)
                    .reverse()
                    .flatMap((p) => [{ t: p.t, r: p.r }, ...(p.basis ?? [])]);
                const basis = [
                    ...(source.basis ?? []),
                    ...inherited,
                    { t: n.t, r: n.r },
                    ...(n.basis ?? []),
                ];
                result = { ...source, id: n.id, basis };
            } else result = source;
            cloneKinds.set(n, result ? signature(result) : null);
        } else if (n.children.length) {
            const children = n.children.map(resolve);
            if (children.some((c) => !c)) result = null;
            else if (children.some((c, i) => c !== n.children[i]))
                result = { ...n, children: children as GeometryNode[] };
        }
        active.delete(n);
        cache.set(n, result);
        return result;
    }

    function depends(source: GeometryNode, target: GeometryNode) {
        const seen = new Set();

        function visit(n: GeometryNode | undefined): boolean {
            if (!n || seen.has(n)) return false;
            if (n === target) return true;
            seen.add(n);
            return n.type === 'clone'
                ? visit(byId.get(n.referenceId ?? 0))
                : n.children.some(visit);
        }

        return visit(source);
    }

    return { resolve, depends, byId };
}
