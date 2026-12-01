import { cloneGraph } from './clones';
import { createNode, referenceInfo } from './nodes';
import { argumentError, signature } from './signature';
import {
    ancestors,
    flatten,
    inputError,
    moveArgument,
    moveToRoot,
    reorder,
    unwrap,
    wrap,
} from './tree';
import type { GeometryNode, NodeType, ProjectState } from './types';

export type NodePatch = Partial<
    Omit<GeometryNode, 'id' | 'type' | 'children' | 'part'>
>;
export type Command =
    | { type: 'add'; kind: NodeType }
    | { type: 'update'; id: number; patch: NodePatch }
    | { type: 'remove'; id: number }
    | { type: 'duplicate' }
    | { type: 'detach'; id: number | number[] }
    | { type: 'attach'; source: number; target: number; index?: number }
    | { type: 'reorder'; source: number; target: number; after: boolean }
    | { type: 'visibility'; id: number }
    | { type: 'explode'; group: 'plaster' | 'forms'; value: number };

export function applyCommand(
    project: ProjectState,
    command: Command,
): ProjectState {
    const state = structuredClone(project),
        nodes = flatten([...state.roots, ...state.references]);

    const find = (id: number) => {
        const n = nodes.find((n) => n.id === id);
        if (!n) throw Error('Object no longer exists.');
        return n;
    };

    let nextId = Math.max(0, ...nodes.map((n) => n.id));

    const number = (type: NodeType) =>
        1 +
        Math.max(
            0,
            ...nodes.filter((n) => n.type === type).map((n) => n.number ?? 1),
        );

    const graph = cloneGraph([...state.roots, ...state.references]);
    nodes.filter((n) => n.type === 'clone').forEach((n) => graph.resolve(n));
    switch (command.type) {
        case 'add': {
            if (command.kind === 'clone') {
                const sources = state.selection.length
                    ? state.selection
                    : [null];
                const clones = sources.map((referenceId, index) =>
                    createNode('clone', ++nextId, {
                        number: number('clone') + index,
                        referenceId,
                    }),
                );
                state.roots.push(...clones);
                state.selection = clones.map((n) => n.id);
                break;
            }
            const node = createNode(command.kind, ++nextId, {
                number: number(command.kind),
            });
            if (command.kind in referenceInfo) {
                node.t =
                    command.kind === 'cube'
                        ? [150, 0, 0]
                        : command.kind === 'ruler'
                          ? [-150, 0, 0]
                          : [0, 250, 0];
                state.references.push(node);
            } else if (
                [
                    'loft',
                    'lathe',
                    'polar',
                    'planar',
                    'sum',
                    'difference',
                    'union',
                ].includes(command.kind)
            ) {
                const args =
                    command.kind === 'loft'
                        ? nodes.filter((n) => state.selection.includes(n.id))
                        : state.selection
                              .map((id) => nodes.find((n) => n.id === id))
                              .filter((n): n is GeometryNode => !!n);
                const error = wrap(state.roots, node, args);
                if (error) throw Error(error);
            } else state.roots.push(node);
            state.selection = [node.id];
            break;
        }
        case 'update': {
            const node = find(command.id);
            Object.assign(node, command.patch);
            for (const value of Object.values(command.patch))
                if (typeof value === 'number' && !Number.isFinite(value))
                    throw Error('Enter a finite number.');
            if (
                node.radius < 0 ||
                node.radiusX < 0 ||
                node.radiusY < 0 ||
                node.thickness < 0 ||
                node.referenceRadius <= 0
            )
                throw Error(
                    'Radii and thickness must be nonnegative; reference radius must be positive.',
                );
            for (const vector of [node.planeU, node.planeV])
                if (
                    vector.length !== 3 ||
                    vector.some((v) => !Number.isFinite(v))
                )
                    throw Error(
                        'Plane vectors must have three finite coordinates.',
                    );
            if (node.phase < 0 || node.phase > 1 || Math.abs(node.bulge) > 1)
                throw Error('Phase must be 0–1 and bulge −1–1.');
            if (
                !Number.isInteger(node.n) ||
                node.n < 3 ||
                node.n > 8192 ||
                !Number.isInteger(node.frequency) ||
                node.frequency < 1 ||
                node.frequency > 8192
            )
                throw Error('Invalid side count or frequency.');
            if (node.lengthCm < 0.1 || node.lengthCm > 300)
                throw Error('Ruler length must be 0.1–300 cm.');
            if (
                Array.isArray(node.value) &&
                (!node.value.length ||
                    node.value.some((v) => !Number.isFinite(v)))
            )
                throw Error('Enter a numeric tuple.');
            if (node.type === 'clone' && node.referenceId !== null) {
                const source = nodes.find((n) => n.id === node.referenceId);
                if (source && graph.depends(source, node))
                    throw Error('This reference would create a cycle.');
                cloneGraph([...state.roots, ...state.references]).resolve(node);
            }
            for (const parent of ancestors(state.roots, node.id) ?? []) {
                const error = argumentError(parent.type, parent.children);
                if (error) throw Error(error);
            }
            break;
        }
        case 'remove': {
            const node = find(command.id);
            if (node.type in referenceInfo)
                state.references = state.references.filter((n) => n !== node);
            else unwrap(state.roots, node);
            state.selection = state.selection.filter((id) => id !== node.id);
            state.hidden = state.hidden.filter((id) => id !== node.id);
            break;
        }
        case 'duplicate': {
            const selected = state.selection
                .map((id) => nodes.find((n) => n.id === id))
                .filter(
                    (n): n is GeometryNode =>
                        !!n &&
                        !ancestors(state.roots, n.id)?.some((p) =>
                            state.selection.includes(p.id),
                        ),
                );
            state.selection = [];
            for (const node of selected) {
                const copy = structuredClone(node),
                    mapping = new Map<number, number>();
                for (const child of flatten([copy])) {
                    mapping.set(child.id, ++nextId);
                    child.id = nextId;
                    child.number = number(child.type);
                    nodes.push(child);
                }
                for (const child of flatten([copy]))
                    if (
                        child.referenceId !== null &&
                        mapping.has(child.referenceId)
                    )
                        child.referenceId = mapping.get(child.referenceId)!;
                const parent = ancestors(state.roots, node.id)?.at(-1);
                if (node.type in referenceInfo) state.references.push(copy);
                else if (
                    parent &&
                    ['loft', 'sum', 'difference'].includes(parent.type)
                )
                    parent.children.splice(
                        parent.children.indexOf(node) + 1,
                        0,
                        copy,
                    );
                else state.roots.push(copy);
                state.selection.push(copy.id);
            }
            break;
        }
        case 'attach': {
            const source = find(command.source),
                target = find(command.target);
            if (graph.depends(source, target))
                throw Error('This reference would create a cycle.');
            const error = moveArgument(
                state.roots,
                target,
                source,
                command.index,
            );
            if (error) throw Error(error);
            state.selection = [target.id];
            break;
        }
        case 'detach': {
            const ids = Array.isArray(command.id) ? command.id : [command.id];
            const sources = ids
                .map(find)
                .filter(
                    (source) =>
                        !ancestors(state.roots, source.id)?.some((parent) =>
                            ids.includes(parent.id),
                        ),
                );
            sources.forEach((source) => moveToRoot(state.roots, source));
            state.selection = sources.map((source) => source.id);
            break;
        }
        case 'reorder': {
            const source = find(command.source),
                target = find(command.target),
                parent = ancestors(state.roots, source.id)?.at(-1),
                siblings = parent?.children ?? state.roots;
            if (siblings.includes(target))
                reorder(siblings, source, target, command.after);
            else {
                const destination = ancestors(state.roots, target.id)?.at(-1);
                if (!destination && state.roots.includes(target)) {
                    moveToRoot(
                        state.roots,
                        source,
                        state.roots.indexOf(target) + Number(command.after),
                    );
                    break;
                }
                if (!destination || graph.depends(source, destination))
                    throw Error('Choose compatible siblings.');
                const error = moveArgument(
                    state.roots,
                    destination,
                    source,
                    destination.children.indexOf(target) +
                        Number(command.after),
                );
                if (error) throw Error(error);
            }
            break;
        }
        case 'visibility': {
            const visible = state.hidden.includes(command.id);
            state.hidden = visible
                ? state.hidden.filter((id) => id !== command.id)
                : [...state.hidden, command.id];
            state.shownProfiles = visible
                ? [...new Set([...state.shownProfiles, command.id])]
                : state.shownProfiles.filter((id) => id !== command.id);
            break;
        }
        case 'explode':
            state.spreads[command.group] = Math.min(
                200,
                Math.max(0, command.value),
            );
            break;
    }
    return state;
}

export function argumentCandidates(state: ProjectState, target: GeometryNode) {
    const graph = cloneGraph([...state.roots, ...state.references]);
    const nodes = flatten(state.roots);
    nodes.filter((n) => n.type === 'clone').forEach((n) => graph.resolve(n));
    return nodes.filter(
        (source) =>
            !graph.depends(source, target) &&
            !inputError(state.roots, target, source),
    );
}

export function nodeKind(node: GeometryNode) {
    return node.type in referenceInfo
        ? 'Reference'
        : node.type === 'part'
          ? 'Component'
          : ['plaster', 'forms'].includes(node.type)
            ? 'Assembly'
            : signature(node);
}
