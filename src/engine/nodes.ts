import type { GeometryNode, NodeType, ProjectState } from './types';

export const toolDescriptions = {
    circle: 'Circular profile',
    ellipse: 'X and Y radii',
    polygon: 'Regular polygon with curved edges',
    triangular: 'Triangle wave',
    lathe: 'Section × axial profile',
    loft: 'Surface through profiles',
    union: 'Boolean union of two surfaces',
    const: 'Constant number',
    sine: 'Periodic number',
    polar: 'Radius → curve in a plane',
    planar: 'Scalar → graph in a plane',
    sum: 'Add matching values',
    difference: 'Subtract in order',
    clone: 'Linked copy of an object',
} as const;
export const referenceInfo = {
    cube: { label: 'Rubik’s cube', description: '57 × 57 × 57 mm' },
    ruler: {
        label: 'Vertical ruler',
        description: '1 mm divisions · alternating 10 cm bands',
    },
    tea: {
        label: 'Tea set',
        description: '120 mm teapot · 76 mm cup diameter',
    },
};

export function createNode(
    type: NodeType,
    id: number,
    fields: Partial<GeometryNode> = {},
): GeometryNode {
    return {
        id,
        type,
        children: [],
        t: [0, 0, 0],
        r: [0, 0, 0],
        planeU: [1, 0, 0],
        planeV: [0, 1, 0],
        radius: 30,
        radiusX: 30,
        radiusY: 20,
        n: 6,
        phase: 0,
        bulge: 0,
        amplitude: 1,
        frequency: 1,
        offset: 0,
        referenceRadius: 1,
        value: 1,
        thickness: 0,
        closeBottom: false,
        closeTop: false,
        glaze: false,
        glazeColor: '#377c78',
        interpolate: 'smooth',
        referenceId: null,
        lengthCm: 30,
        ...fields,
    };
}

export function nodeName(node: GeometryNode) {
    return (
        node.label ??
        (node.type in referenceInfo
            ? referenceInfo[node.type as keyof typeof referenceInfo].label +
              (node.number && node.number > 1 ? ' ' + node.number : '')
            : undefined) ??
        `${node.type[0].toUpperCase()}${node.type.slice(1)} ${String(node.number ?? node.id).padStart(2, '0')}`
    );
}

export const defaultViewport = {
    az: 0.62,
    el: 0.24,
    zoom: 1,
    pan: [0, 0],
    focus: [-48, 0, 150],
    span: 300,
    wire: false,
};
export const defaultMoldSettings = {
    wall: 20,
    tool: 3,
    count: 0,
    clearance: 0.15,
    holeDiameter: 13.5,
};

export function emptyProject(): ProjectState {
    return {
        roots: [],
        references: [],
        selection: [],
        hidden: [],
        shownProfiles: [],
        spreads: { plaster: 200, forms: 30 },
        recipe: null,
        viewport: structuredClone(defaultViewport),
    };
}

export function exampleProject(): ProjectState {
    const project = emptyProject();
    project.roots = [
        createNode('loft', 1, {
            children: [
                [29, 0],
                [35, 13],
                [54, 62],
                [51, 97],
                [28, 128],
                [29, 149],
            ].map(([radius, z], i) =>
                createNode('circle', i + 2, {
                    radius,
                    t: [0, 0, z],
                    number: i + 1,
                }),
            ),
        }),
    ];
    project.references = [
        createNode('ruler', 8, { t: [-150, 0, 0], label: 'Vertical ruler' }),
    ];
    project.selection = [4];
    return project;
}
