/** Distances are millimeters; rotations are degrees; phases are turns. */
export type Vector = number[];
export type Rows = Vector[][];
export type Triangles = Vector[][] & { skinNormals?: Float32Array };
export type NodeType =
    | 'const'
    | 'sine'
    | 'triangular'
    | 'circle'
    | 'ellipse'
    | 'polygon'
    | 'polar'
    | 'planar'
    | 'loft'
    | 'lathe'
    | 'sum'
    | 'difference'
    | 'union'
    | 'clone'
    | 'cube'
    | 'ruler'
    | 'tea'
    | 'plaster'
    | 'forms'
    | 'part';
export type ShapeKind =
    'Scalar' | 'Curve' | 'Surface' | 'Mesh surface' | `Tuple[${number}]` | null;
export interface Transform {
    t: Vector;
    r: Vector;
    basis?: Transform[];
}
export interface GeometryNode extends Transform {
    id: number;
    type: NodeType;
    children: GeometryNode[];
    label?: string;
    number?: number;
    planeU: Vector;
    planeV: Vector;
    /** A single lathe child occupies the profile slot when true. */
    profileOnly?: boolean;
    radius: number;
    radiusX: number;
    radiusY: number;
    n: number;
    phase: number;
    bulge: number;
    amplitude: number;
    frequency: number;
    offset: number;
    referenceRadius: number;
    value: number | number[];
    thickness: number;
    closeBottom: boolean;
    closeTop: boolean;
    glaze: boolean;
    glazeColor: string;
    interpolate: 'linear' | 'smooth';
    referenceId: number | null;
    inputKind?: ShapeKind;
    lengthCm: number;
    period?: number;
    wavelength?: number;
    part?: FabricationPart;
}
export interface MeshData {
    rows?: Rows;
    triangles?: Triangles;
}
export interface DisplayMesh extends MeshData {
    id: number;
    color?: number[];
    glazed?: boolean;
    offset?: Vector;
}
export interface DisplayCurve {
    id: number;
    points: Vector[];
}
export interface FabricationPart {
    name: string;
    triangles: Triangles;
    printTriangles?: Triangles;
    direction: Vector;
    release: Vector;
    svg?: string;
    formIndex?: number;
}
export interface MoldSettings {
    wall: number;
    tool: number;
    count: number;
    clearance: number;
    holeDiameter: number;
}
export interface MoldKit {
    parts: FabricationPart[];
    forms: FabricationPart[];
    pieces: number;
    sides: number;
    tool: number;
    holeDiameter: number;
    R: number;
    center: Vector;
    low: number;
    high: number;
    baseHeight: number;
}
export interface MoldRecipe {
    sourceId: number;
    source: string;
    settings: MoldSettings;
}
export interface ViewState {
    az: number;
    el: number;
    zoom: number;
    pan: number[];
    focus: Vector;
    span: number;
    wire: boolean;
}
export interface ProjectState {
    roots: GeometryNode[];
    references: GeometryNode[];
    selection: number[];
    hidden: number[];
    shownProfiles: number[];
    spreads: { plaster: number; forms: number };
    recipe: MoldRecipe | null;
    viewport: ViewState;
}
export interface Scene {
    meshes: DisplayMesh[];
    curves: DisplayCurve[];
    objects: Map<number, MeshData[]>;
    rows: Map<number, Rows>;
    generated: GeometryNode[];
    kit: MoldKit | null;
    bounds: Vector[];
    errors: string[];
}
