import { z } from 'zod';

import { cloneGraph } from './clones';
import { geometryKey } from './glaze';
import {
    createNode,
    defaultMoldSettings,
    defaultViewport,
    emptyProject,
} from './nodes';
import { flatten } from './tree';
import type { GeometryNode, NodeType, ProjectState } from './types';
import { migrateWaveOffsets } from './waveOffsets';

const finite = z.number().finite();
const vector = z.tuple([finite, finite, finite]);
const functions = z.enum([
    'circle',
    'ellipse',
    'polygon',
    'loft',
    'union',
    'lathe',
    'polar',
    'planar',
    'sine',
    'triangular',
    'sum',
    'difference',
    'const',
    'clone',
]);
const kinds = z.union([functions, z.enum(['cube', 'ruler', 'tea'])]);
const base = z.object({
    id: z.number().int().positive(),
    type: kinds,
    planeU: vector.optional(),
    planeV: vector.optional(),
    profileOnly: z.boolean().optional(),
    t: vector,
    r: vector,
    label: z.string().max(200).optional(),
    number: finite.optional(),
    radius: finite.nonnegative().optional(),
    radiusX: finite.nonnegative().optional(),
    radiusY: finite.nonnegative().optional(),
    n: z.number().int().min(3).max(8192).optional(),
    phase: finite.min(0).max(1).optional(),
    bulge: finite.min(-1).max(1).optional(),
    amplitude: finite.optional(),
    frequency: z.number().int().min(1).max(8192).optional(),
    offset: finite.optional(),
    period: finite.positive().optional(),
    wavelength: finite.positive().optional(),
    referenceRadius: finite.positive().optional(),
    thickness: finite.nonnegative().optional(),
    lengthCm: finite.min(0.1).max(300).optional(),
    value: z.union([finite, z.array(finite).min(1).max(64)]).optional(),
    closeTop: z.boolean().optional(),
    closeBottom: z.boolean().optional(),
    glaze: z.boolean().optional(),
    glazeColor: z
        .string()
        .regex(/^#[0-9a-f]{6}$/i)
        .optional(),
    interpolate: z.enum(['linear', 'smooth']).optional(),
    referenceId: z.number().int().nullable().optional(),
    inputKind: z
        .string()
        .regex(/^(Curve|Surface|Scalar|Tuple\[\d+\])$/)
        .optional(),
    basis: z
        .array(z.object({ t: vector, r: vector }))
        .max(128)
        .optional(),
    children: z.array(z.unknown()).max(10000),
});
export const moldSettingsSchema = z.object({
    wall: finite.min(8).max(200),
    tool: finite.min(1).max(20),
    count: z
        .number()
        .int()
        .refine((n) => n === 0 || (n >= 2 && n <= 12)),
    clearance: finite.min(0).max(1),
    holeDiameter: finite.positive(),
});
const ids = z.array(z.number().int());
const fileSchema = z.object({
    format: z.literal('forma-project'),
    version: z.literal(1),
    units: z.literal('mm'),
    roots: z.array(z.unknown()),
    references: z.array(z.unknown()).optional(),
    selection: ids.optional(),
    shownProfiles: ids.optional(),
    hidden: ids.optional(),
    formLayout: finite.optional(),
    spreads: z
        .object({
            plaster: finite.min(0).max(200),
            forms: finite.min(0).max(200),
        })
        .optional(),
    viewport: z
        .object({
            az: finite,
            el: finite,
            zoom: finite.positive(),
            pan: z.tuple([finite, finite]),
            focus: vector.optional(),
            span: finite.positive().optional(),
            wire: z.boolean(),
            gypsum: z.boolean().optional(),
            tooling: z.boolean().optional(),
            vase: z.boolean().optional(),
            spread: finite.optional(),
        })
        .optional(),
    mold: moldSettingsSchema
        .partial()
        .extend({
            sourceId: z.number().int().nullable(),
            generated: z.boolean().optional(),
            source: z.string().optional(),
        })
        .optional(),
});

export function readProject(text: string): ProjectState {
    try {
        return parseProject(text);
    } catch (error) {
        if (error instanceof SyntaxError)
            throw Error(
                'This file is not valid JSON. Choose an ilo poki project file.',
            );
        if (error instanceof z.ZodError)
            throw Error(
                'This is not a valid ilo poki project, or it uses unsupported values. Choose a saved project file.',
            );
        throw error;
    }
}

function parseProject(text: string): ProjectState {
    if (text.length > 10_000_000) throw Error('Project file is too large.');
    const data = fileSchema.parse(JSON.parse(text));
    const seen = new Set<number>();
    let count = 0;

    function readNode(
        input: unknown,
        depth = 0,
        reference = false,
    ): GeometryNode {
        if (depth > 80 || ++count > 10000)
            throw Error('Project tree is too large or deeply nested.');
        const value = base.parse(input);
        if (seen.has(value.id)) throw Error('Duplicate object ID.');
        seen.add(value.id);
        if (!reference && !functions.safeParse(value.type).success)
            throw Error('References must be outside the function tree.');
        if (reference && !['cube', 'ruler', 'tea'].includes(value.type))
            throw Error('Invalid scale reference.');
        const { inputKind, ...fields } = value;
        const node = createNode(value.type as NodeType, value.id, {
            ...fields,
            children: value.children.map((c) => readNode(c, depth + 1)),
            inputKind: inputKind as GeometryNode['inputKind'],
        });
        if (value.type === 'sine' && value.frequency === undefined)
            node.frequency = Math.max(
                1,
                Math.round(1 / (value.period ?? value.wavelength ?? 1)),
            );
        if (
            ['polar', 'planar', 'lathe', 'union'].includes(node.type) &&
            node.children.length >
                (['polar', 'planar'].includes(node.type) ? 1 : 2)
        )
            throw Error('Too many function arguments.');
        return node;
    }

    const state = emptyProject();
    state.roots = data.roots.map((n) => readNode(n));
    state.references = (data.references ?? []).map((n) => readNode(n, 0, true));
    migrateWaveOffsets(state.roots, state.references);
    state.selection = data.selection ?? [];
    state.shownProfiles = data.shownProfiles ?? [];
    state.hidden = data.hidden ?? [];
    state.spreads = data.spreads
        ? {
              plaster: data.spreads.plaster,
              forms: data.formLayout === 2 ? data.spreads.forms : 0,
          }
        : state.spreads;
    if (data.viewport) {
        state.viewport = {
            ...defaultViewport,
            ...data.viewport,
            focus: data.viewport.focus ?? defaultViewport.focus,
            span: data.viewport.span ?? defaultViewport.span,
        };
        if (!data.hidden) {
            if (data.viewport.gypsum === false) state.hidden.push(-1);
            if (data.viewport.tooling === false) state.hidden.push(-2);
            if (data.viewport.vase === false)
                state.hidden.push(...state.roots.map((n) => n.id));
        }
        if (!data.spreads && data.viewport.spread !== undefined)
            state.spreads = {
                plaster: Math.min(200, Math.max(0, data.viewport.spread)),
                forms: 0,
            };
    }
    const graph = cloneGraph([...state.roots, ...state.references]);
    for (const n of flatten(state.roots))
        if (
            n.type === 'clone' &&
            n.referenceId !== null &&
            n.referenceId > 0 &&
            !graph.resolve(n)
        )
            throw Error('Missing or cyclic clone reference.');
    if (data.mold) {
        const settings = moldSettingsSchema.parse({
            ...defaultMoldSettings,
            ...data.mold,
        });
        const source = state.roots.find((n) => n.id === data.mold?.sourceId);
        const resolved = source && graph.resolve(source);
        if (source && resolved && (data.mold.generated ?? true))
            state.recipe = {
                sourceId: source.id,
                source: data.mold.source ?? geometryKey(resolved),
                settings,
            };
    }
    return state;
}

export function projectDocument(state: ProjectState) {
    return {
        format: 'forma-project',
        version: 1,
        units: 'mm',
        roots: state.roots,
        references: state.references,
        selection: state.selection,
        hidden: state.hidden,
        shownProfiles: state.shownProfiles,
        formLayout: 2,
        spreads: state.spreads,
        viewport: state.viewport,
        mold: state.recipe
            ? {
                  sourceId: state.recipe.sourceId,
                  source: state.recipe.source,
                  ...state.recipe.settings,
                  generated: true,
              }
            : undefined,
    };
}

export function serializeProject(state: ProjectState) {
    return JSON.stringify(projectDocument(state), null, 2);
}
