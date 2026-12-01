import { argumentError, signature } from './compile';
import type { GeometryNode } from './types';

export function flatten(nodes: GeometryNode[]): GeometryNode[] {
    return nodes.flatMap((n) => [n, ...flatten(n.children)]);
}

export function ancestors(
    nodes: GeometryNode[],
    id: number,
    path: GeometryNode[] = [],
): GeometryNode[] | null {
    for (const n of nodes) {
        if (n.id === id) return path;
        const found = ancestors(n.children, id, [...path, n]);
        if (found) return found;
    }
    return null;
}

function inherit(node: GeometryNode, path: GeometryNode[]) {
    if (!['Curve', 'Surface', 'Mesh surface'].includes(signature(node) ?? ''))
        return;
    for (const n of path.slice().reverse()) {
        if (n.t.some(Boolean) || n.r.some(Boolean))
            (node.basis ??= []).push({ t: [...n.t], r: [...n.r] });
        if (n.basis?.length) (node.basis ??= []).push(...n.basis);
    }
}

function preserveLatheSlot(parent: GeometryNode, previous: GeometryNode[]) {
    if (parent.type !== 'lathe') return;
    if (parent.children.length === 1 && previous.length === 2)
        parent.profileOnly = parent.children[0] === previous[1];
    else if (parent.children.length !== 1) delete parent.profileOnly;
}

// Keep unfinished functions in place when their arguments move.
function detach(nodes: GeometryNode[], ids: Set<number>, nested = false) {
    for (let i = nodes.length - 1; i >= 0; i--) {
        const n = nodes[i];
        if (ids.has(n.id)) {
            nodes.splice(i, 1);
            continue;
        }
        const kind = signature(n);
        const previous = [...n.children];
        detach(n.children, ids, true);
        preserveLatheSlot(n, previous);
        if (!n.children.length && ['sum', 'difference'].includes(n.type))
            n.inputKind = nested ? kind : null;
    }
}

export function wrap(
    roots: GeometryNode[],
    node: GeometryNode,
    args: GeometryNode[],
) {
    if (!args.length) {
        roots.push(node);
        return '';
    }
    const error = argumentError(node.type, args);
    if (error) return error;
    const ids = new Set(args.map((n) => n.id)),
        paths = args.map((n) => ancestors(roots, n.id) ?? []);
    if (paths.some((path) => path.some((n) => ids.has(n.id))))
        return 'Select a function or its descendants separately.';
    const parent = paths[0].at(-1),
        siblings = parent?.children ?? roots;
    node.children = args;
    // Preserve the argument slot when the wrapper has the same output type.
    if (
        paths.every((p) => p.at(-1) === parent) &&
        (!parent || signature(node) === signature(args[0]))
    ) {
        const index = siblings.findIndex((n) => ids.has(n.id));
        const rest = siblings.filter((n) => !ids.has(n.id));
        rest.splice(index, 0, node);
        siblings.splice(0, siblings.length, ...rest);
    } else {
        args.forEach((n, i) => inherit(n, paths[i]));
        detach(roots, ids);
        roots.push(node);
    }
    return '';
}

export function unwrap(roots: GeometryNode[], n: GeometryNode) {
    const path = ancestors(roots, n.id) ?? [],
        parent = path.at(-1),
        siblings = parent?.children ?? roots;
    if (
        !parent ||
        ((!['polar', 'planar'].includes(parent.type) ||
            n.children.length <= 1) &&
            (!['lathe', 'union'].includes(parent.type) ||
                parent.children.length - 1 + n.children.length <= 2) &&
            n.children.every((c) => signature(c) === signature(n)))
    ) {
        n.children.forEach((c) => inherit(c, [n]));
        const kind = parent && signature(parent);
        const previous = [...siblings];
        siblings.splice(siblings.indexOf(n), 1, ...n.children);
        if (parent) preserveLatheSlot(parent, previous);
        if (
            parent &&
            !siblings.length &&
            ['sum', 'difference'].includes(parent.type)
        )
            parent.inputKind = path.length > 1 ? kind : null;
        detach(roots, new Set());
    } else {
        n.children.forEach((c) => inherit(c, [...path, n]));
        detach(roots, new Set([n.id]));
        roots.push(...n.children);
    }
}

export const takesArguments = (n: GeometryNode) =>
    ['polar', 'planar', 'lathe', 'union', 'loft', 'sum', 'difference'].includes(
        n.type,
    );

export function inputError(
    roots: GeometryNode[],
    target: GeometryNode,
    source: GeometryNode,
) {
    if (!source || !target || !takesArguments(target))
        return 'Choose a function that takes arguments.';
    if (source === target || ancestors([source], target.id))
        return 'A function cannot contain itself.';
    if (target.children.includes(source))
        return 'This function is already an argument.';
    const kind = signature(source);
    if (target.type === 'union')
        return target.children.length >= 2
            ? 'Both union slots are filled.'
            : ['Surface', 'Mesh surface'].includes(kind ?? '')
              ? ''
              : 'Union needs a surface.';
    if (kind === 'Mesh surface')
        return 'A mesh surface can be used in another union.';
    if (['polar', 'planar'].includes(target.type)) {
        if (target.children.length) return 'The scalar slot is filled.';
        return kind === 'Scalar' ? '' : 'Choose a scalar function.';
    }
    if (target.type === 'lathe' && target.children.length >= 2)
        return 'Both lathe arguments are filled.';
    if (target.type === 'lathe')
        return kind === 'Curve' ? '' : 'Lathe needs two curves.';
    if (target.type === 'loft')
        return kind === 'Curve' ? '' : 'Loft needs a curve.';
    const expected = signature(target);
    if (!kind || (expected && kind !== expected))
        return (
            'Choose ' +
            (expected
                ? 'a matching ' + expected.toLowerCase()
                : 'function with a known output shape') +
            '.'
        );
    return '';
}

export function moveArgument(
    roots: GeometryNode[],
    target: GeometryNode,
    source: GeometryNode,
    index = target.type === 'lathe' && target.profileOnly
        ? 0
        : target.children.length,
) {
    const error = inputError(roots, target, source);
    if (error) return error;
    if (
        target.type === 'lathe' &&
        (index < 0 || index > 1 || !Number.isInteger(index))
    )
        return 'Choose a lathe argument slot.';
    if (
        target.type === 'lathe' &&
        target.children.length === 1 &&
        index === (target.profileOnly ? 1 : 0)
    )
        return 'This lathe slot is filled.';
    const path = ancestors(roots, source.id) ?? [],
        oldParent = path.at(-1);
    if (
        oldParent &&
        ['sum', 'difference'].includes(oldParent.type) &&
        oldParent.children.length === 1
    ) {
        oldParent.inputKind = path.length > 1 ? signature(oldParent) : null;
    }
    const siblings = oldParent?.children ?? roots;
    const previous = [...siblings];
    siblings.splice(siblings.indexOf(source), 1);
    if (oldParent) preserveLatheSlot(oldParent, previous);
    target.children.splice(index, 0, source);
    if (target.type === 'lathe') {
        if (target.children.length === 1) target.profileOnly = index === 1;
        else delete target.profileOnly;
    }
    return '';
}

export function moveToRoot(
    roots: GeometryNode[],
    source: GeometryNode,
    index = roots.length,
) {
    const path = ancestors(roots, source.id);
    if (!path?.length) return;
    inherit(source, path);
    detach(roots, new Set([source.id]));
    roots.splice(index, 0, source);
}

export function reorder(
    siblings: GeometryNode[],
    source: GeometryNode,
    target: GeometryNode,
    after: boolean,
) {
    const from = siblings.indexOf(source);
    if (
        from < 0 ||
        from === siblings.indexOf(target) ||
        !siblings.includes(target)
    )
        return false;
    const rest = siblings.filter((n) => n !== source);
    const index = rest.indexOf(target) + Number(after);
    if (index === from) return false;
    siblings.splice(from, 1);
    siblings.splice(index, 0, source);
    return true;
}
