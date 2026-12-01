import { cloneGraph } from './clones';
import { compile, place, signature } from './compile';
import { geometryKey, loftMaterial } from './glaze';
import { ceramicSkin } from './kernels/ceramic';
import { generateMolds } from './kernels/molds';
import { referenceMeshes } from './kernels/references';
import { angularSamples, surfaceRows } from './kernels/sampling';
import { formColor } from './kernels/sheets';
import { unionTriangles } from './kernels/union';
import { generateUnionMolds } from './kernels/unionMolds';
import { createNode, nodeName } from './nodes';
import { ancestors, flatten, takesArguments } from './tree';
import type {
    DisplayMesh,
    GeometryNode,
    MeshData,
    MoldKit,
    ProjectState,
    Rows,
    Scene,
    Vector,
} from './types';

export function ready(node: GeometryNode): boolean {
    if (
        node.type === 'union' &&
        (node.children.length !== 2 ||
            node.children.some(
                (c) =>
                    !['Surface', 'Mesh surface'].includes(signature(c) ?? ''),
            ))
    )
        return false;
    if (node.type === 'loft' && node.children.length < 2) return false;
    if (
        ['polar', 'planar'].includes(node.type) &&
        signature(node.children[0] ?? node) !== 'Scalar'
    )
        return false;
    if (
        ['loft', 'lathe'].includes(node.type) &&
        node.children.some((c) => signature(c) !== 'Curve')
    )
        return false;
    if (
        ['sum', 'difference'].includes(node.type) &&
        node.children.some((c) => signature(c) !== signature(node.children[0]))
    )
        return false;
    return (
        (node.type !== 'lathe' || node.children.length === 2) &&
        (!takesArguments(node) || node.children.length > 0) &&
        node.children.every(ready)
    );
}

/** One cache per editor: no mutable global scene or cross-request state. */
export function createSceneEngine() {
    const samples = new Map<string, { rows?: Rows; meshes: MeshData[] }>();
    let moldCache: { key: string; kit: MoldKit } | null = null;

    function sample(node: GeometryNode) {
        const key = geometryKey(node);
        const cached = samples.get(key);
        if (cached) return cached;
        const rows =
            node.type === 'union'
                ? undefined
                : surfaceRows(node, angularSamples(node));
        const meshes = rows
            ? [
                  { rows },
                  ...ceramicSkin(
                      rows,
                      node.closeBottom,
                      node.thickness,
                      node.closeTop,
                  ),
              ]
            : [{ triangles: unionTriangles(node) }];
        const value = { rows, meshes };
        samples.set(key, value);
        if (samples.size > 40) samples.delete(samples.keys().next().value!);
        return value;
    }

    return {
        build(
            state: Omit<ProjectState, 'viewport'> & {
                viewport: Pick<ProjectState['viewport'], 'wire'>;
            },
        ): Scene {
            const scene: Scene = {
                meshes: [],
                curves: [],
                objects: new Map(),
                rows: new Map(),
                generated: [],
                kit: null,
                bounds: [
                    [Infinity, Infinity, Infinity],
                    [-Infinity, -Infinity, -Infinity],
                ],
                errors: [],
            };
            let graph = cloneGraph([...state.roots, ...state.references]);
            flatten(state.roots)
                .filter((n) => n.type === 'clone')
                .forEach((n) => graph.resolve(n));
            const hidden = new Set(state.hidden);

            function profile(node: GeometryNode, parents: GeometryNode[] = []) {
                const effective = graph.resolve(node);
                if (!effective || hidden.has(node.id)) return;
                const evaluate = compile(effective);
                scene.curves.push({
                    id: node.id,
                    points: [...angularSamples(effective), 1].map((u) =>
                        parents.reduceRight(
                            (point, parent) => place(point, parent),
                            evaluate(u) as Vector,
                        ),
                    ),
                });
            }

            for (const root of state.roots) {
                try {
                    const effective = graph.resolve(root);
                    if (!effective || !ready(effective)) continue;
                    const kind = signature(effective);
                    if (kind === 'Curve') profile(root);
                    if (kind === 'Surface' || kind === 'Mesh surface') {
                        const result = sample(effective);
                        scene.objects.set(root.id, result.meshes);
                        if (result.rows) scene.rows.set(root.id, result.rows);
                        if (!hidden.has(root.id))
                            scene.meshes.push(
                                ...result.meshes.map((mesh) => ({
                                    ...mesh,
                                    id: root.id,
                                    ...loftMaterial(effective),
                                })),
                            );
                    }
                    for (const child of flatten(root.children))
                        if (
                            signature(child) === 'Curve' &&
                            (state.viewport.wire ||
                                state.selection.includes(child.id) ||
                                state.shownProfiles.includes(child.id))
                        )
                            profile(child, ancestors([root], child.id) ?? []);
                } catch (error) {
                    scene.errors.push(
                        nodeName(root) +
                            ': ' +
                            (error instanceof Error
                                ? error.message
                                : String(error)),
                    );
                }
            }
            const recipe = state.recipe,
                source =
                    recipe && state.roots.find((n) => n.id === recipe.sourceId),
                effective = source && graph.resolve(source);
            if (
                recipe &&
                source &&
                effective &&
                geometryKey(effective) === recipe.source
            ) {
                try {
                    const key = recipe.source + JSON.stringify(recipe.settings);
                    if (moldCache?.key !== key) {
                        const rows = scene.rows.get(source.id);
                        if (effective.type !== 'union' && !rows)
                            throw Error(
                                'A mold needs a valid parametric surface.',
                            );
                        moldCache = {
                            key,
                            kit:
                                effective.type === 'union'
                                    ? generateUnionMolds(
                                          scene.objects
                                              .get(source.id)
                                              ?.flatMap(
                                                  (mesh) =>
                                                      mesh.triangles ?? [],
                                              ) ?? [],
                                          recipe.settings,
                                      )
                                    : generateMolds(rows!, recipe.settings),
                        };
                    }
                    scene.kit = moldCache.kit;
                    const kit = scene.kit;
                    scene.generated = (
                        [
                            ['plaster', kit.parts],
                            ['forms', kit.forms],
                        ] as const
                    ).map(([type, parts], i) =>
                        createNode(type, -(i + 1), {
                            label: i ? 'Printable forms' : 'Plaster mold',
                            children: parts.map((part, j) =>
                                createNode(
                                    'part',
                                    -(10000 * (i + 1) + (part.formIndex ?? j)),
                                    {
                                        label: part.name.replaceAll('-', ' '),
                                        part,
                                    },
                                ),
                            ),
                        }),
                    );
                } catch (error) {
                    scene.errors.push(
                        error instanceof Error ? error.message : String(error),
                    );
                }
            } else if (recipe)
                scene.errors.push('Design changed. Generate a new mold.');
            const display = new Map<number, DisplayMesh[]>();
            for (const node of state.references)
                display.set(
                    node.id,
                    referenceMeshes(node.type, node.lengthCm).map((mesh) => ({
                        ...mesh,
                        id: node.id,
                        triangles: mesh.triangles?.map((triangle) =>
                            triangle.map((point) => place(point, node)),
                        ),
                    })),
                );
            for (const group of scene.generated) {
                const assembly: DisplayMesh[] = [];
                for (const child of group.children) {
                    const part = child.part!,
                        kit = scene.kit!;
                    const offset = part.direction.map(
                        (v) => (v * state.spreads.plaster * kit.R) / 100,
                    );
                    if (group.type === 'forms')
                        offset.forEach(
                            (v, i) =>
                                (offset[i] =
                                    v +
                                    (part.release[i] *
                                        state.spreads.forms *
                                        kit.R) /
                                        100),
                        );
                    const upright =
                        part.name.startsWith('base-rim-') ||
                        [
                            'base-pattern-floor',
                            'base-foot-pattern',
                            'base-floor-blank',
                        ].includes(part.name);
                    const triangles = upright
                        ? part.triangles.map((triangle) =>
                              triangle
                                  .map(([x, y, z]) => [
                                      x,
                                      y,
                                      2 * kit.low - kit.baseHeight - z,
                                  ])
                                  .reverse(),
                          )
                        : part.triangles;
                    const mesh = {
                        id: child.id,
                        triangles,
                        offset,
                        color:
                            group.type === 'forms'
                                ? formColor
                                : [0.86, 0.84, 0.76],
                    };
                    assembly.push(mesh);
                    display.set(child.id, [mesh]);
                    if (!hidden.has(group.id) && !hidden.has(child.id))
                        scene.meshes.push(mesh);
                }
                display.set(group.id, assembly);
            }
            graph = cloneGraph([
                ...state.roots,
                ...state.references,
                ...scene.generated,
            ]);

            function displayMeshes(
                node: GeometryNode,
                visited = new Set<number>(),
            ): DisplayMesh[] {
                if (display.has(node.id)) return display.get(node.id)!;
                if (node.type !== 'clone' || visited.has(node.id)) return [];
                visited.add(node.id);
                const source = graph.byId.get(node.referenceId ?? 0);
                if (!source) return [];
                return displayMeshes(source, visited).map((mesh) => ({
                    ...mesh,
                    id: node.id,
                    offset: [0, 0, 0],
                    triangles: mesh.triangles?.map((triangle) =>
                        triangle.map((p) =>
                            place(
                                p.map((v, i) => v + (mesh.offset?.[i] ?? 0)),
                                node,
                            ),
                        ),
                    ),
                }));
            }

            for (const node of [
                ...state.references,
                ...state.roots.filter((n) => n.type === 'clone'),
            ])
                if (!hidden.has(node.id))
                    scene.meshes.push(...displayMeshes(node));

            function track(point: Vector, offset: Vector = [0, 0, 0]) {
                point.forEach((v, i) => {
                    scene.bounds[0][i] = Math.min(
                        scene.bounds[0][i],
                        v + offset[i],
                    );
                    scene.bounds[1][i] = Math.max(
                        scene.bounds[1][i],
                        v + offset[i],
                    );
                });
            }

            for (const mesh of scene.meshes)
                for (const row of mesh.triangles ?? mesh.rows ?? [])
                    for (const point of row) track(point, mesh.offset);
            for (const curve of scene.curves)
                curve.points.forEach((p) => track(p));
            return scene;
        },
    };
}
