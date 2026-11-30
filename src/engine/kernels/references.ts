import type { Triangles, Vector } from '../types';

// Display-only reference assets. Coordinates and displayed dimensions are in mm.
export const referenceInfo = {
    cube: {
        label: 'Rubik’s cube',
        description: '57 × 57 × 57 mm · 3 × 3 cube',
    },
    ruler: {
        label: 'Vertical ruler',
        description: '1 mm divisions · alternating 10 cm bands',
    },
    tea: {
        label: 'Tea set',
        description: '120 mm tall teapot · 76 mm cup diameter',
    },
};

const tau = 2 * Math.PI;
type ReferenceMesh = { color: Vector; triangles: Triangles };
const cache = new Map<string, ReferenceMesh[]>();
const charcoal = [0.105, 0.12, 0.13];
const ivory = [0.965, 0.94, 0.85];
const indigo = [0.2, 0.38, 0.53];

function builder() {
    const materials = new Map<Vector, ReferenceMesh>();

    function triangle(color: Vector, a: Vector, b: Vector, c: Vector) {
        if (!materials.has(color))
            materials.set(color, { color, triangles: [] });
        materials.get(color)!.triangles.push([a, b, c]);
    }

    function quad(color: Vector, a: Vector, b: Vector, c: Vector, d: Vector) {
        triangle(color, a, b, c);
        triangle(color, a, c, d);
    }

    function join(color: Vector, lower: Vector[], upper: Vector[]) {
        const n = Math.max(lower.length, upper.length);
        for (let i = 0; i < n; i++) {
            const j = (i + 1) % n;
            if (lower.length === 1)
                triangle(color, lower[0], upper[j], upper[i]);
            else if (upper.length === 1)
                triangle(color, lower[i], lower[j], upper[0]);
            else quad(color, lower[i], lower[j], upper[j], upper[i]);
        }
    }

    return { quad, join, finish: () => [...materials.values()] };
}

function box(
    m: ReturnType<typeof builder>,
    color: Vector,
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
) {
    const ring = (z: number) => [
        [x0, y0, z],
        [x1, y0, z],
        [x1, y1, z],
        [x0, y1, z],
    ];

    const a = ring(z0),
        b = ring(z1);
    m.join(color, a, b);
    m.quad(color, a[3], a[2], a[1], a[0]);
    m.quad(color, b[0], b[1], b[2], b[3]);
}

function cube(m: ReturnType<typeof builder>) {
    // Exposed strips of the core separate the six grids of chamfered facelets.
    box(m, charcoal, -28.25, -28.25, 0.25, 28.25, 28.25, 56.75);
    const colors = [
        [0.87, 0.13, 0.09],
        [0.96, 0.43, 0.07],
        [0.08, 0.55, 0.31],
        [0.08, 0.36, 0.8],
        [0.98, 0.86, 0.12],
        [0.98, 0.98, 0.96],
    ];
    for (let face = 0; face < 6; face++) {
        const axis = Math.floor(face / 2),
            sign = face % 2 ? -1 : 1;

        const map = (u: number, v: number, depth: number) => {
            const p = [0, 0, 28.5];
            p[axis] += sign * depth;
            p[(axis + 1) % 3] += sign * u;
            p[(axis + 2) % 3] += v;
            return p;
        };

        for (const u of [-18.8, 0, 18.8])
            for (const v of [-18.8, 0, 18.8]) {
                const outline = [
                    [-7.3, -8.6],
                    [7.3, -8.6],
                    [8.6, -7.3],
                    [8.6, 7.3],
                    [7.3, 8.6],
                    [-7.3, 8.6],
                    [-8.6, 7.3],
                    [-8.6, -7.3],
                ];
                const base = outline.map(([a, b]) => map(u + a, v + b, 28.22));
                const top = outline.map(([a, b]) =>
                    map(u + a * 0.98, v + b * 0.98, 28.5),
                );
                const col = colors[face];
                m.join(col, [map(u, v, 28.22)], base);
                m.join(col, base, top);
                m.join(col, top, [map(u, v, 28.5)]);
            }
    }
}

export const defaultRulerCm = 30;
export const maxRulerCm = 1000;

function ruler(m: ReturnType<typeof builder>, lengthCm: number) {
    const height = lengthCm * 10;
    const digits = [
        'abcdef',
        'bc',
        'abdeg',
        'abcdg',
        'bcfg',
        'acdfg',
        'acdefg',
        'abc',
        'abcdefg',
        'abcdfg',
    ];
    const bars: Record<string, number[]> = {
        a: [0, 2, 1, 2],
        b: [1, 1, 1, 2],
        c: [1, 0, 1, 1],
        d: [0, 0, 1, 0],
        e: [0, 0, 0, 1],
        f: [0, 1, 0, 2],
        g: [0, 1, 1, 1],
    };

    const ring = (z: number) => [
        [-5.5, -0.8, z],
        [5.5, -0.8, z],
        [5.5, 0.8, z],
        [-5.5, 0.8, z],
    ];

    for (let bottom = 0; bottom < height; bottom += 100) {
        const top = Math.min(bottom + 100, height),
            dark = bottom % 200 === 100;
        const body = dark ? indigo : ivory,
            ink = dark ? ivory : charcoal;
        m.join(body, ring(bottom), ring(top));
        if (!bottom)
            m.quad(body, ring(0)[3], ring(0)[2], ring(0)[1], ring(0)[0]);
        if (top === height)
            m.quad(
                body,
                ring(top)[0],
                ring(top)[1],
                ring(top)[2],
                ring(top)[3],
            );
        for (const side of [-1, 1]) {
            function mark(x0: number, z0: number, x1: number, z1: number) {
                const lo = Math.max(bottom, z0),
                    hi = Math.min(top, z1);
                if (hi <= lo) return;

                const point = (x: number, z: number) => [
                    -side * x,
                    side * 0.86,
                    z,
                ];

                m.quad(
                    ink,
                    point(x0, lo),
                    point(x1, lo),
                    point(x1, hi),
                    point(x0, hi),
                );
            }

            for (let mm = bottom; mm <= top; mm++) {
                const width = mm % 10 === 0 ? 5.1 : mm % 5 === 0 ? 3.6 : 2;
                mark(-5.5, mm - 0.1, -5.5 + width, mm + 0.1);
                if (
                    mm % 10 ||
                    (mm === top && top < height) ||
                    top - bottom < 2.4
                )
                    continue;
                const label = String(mm / 10),
                    z = Math.max(bottom + 0.15, Math.min(top - 2.15, mm - 1));
                for (let i = 0; i < label.length; i++) {
                    const x = 5.15 - (label.length - i) * 1.6;
                    for (const segment of digits[Number(label[i])]) {
                        const [a, b, c, d] = bars[segment];
                        mark(
                            x + a - 0.09,
                            z + b - 0.09,
                            x + c + 0.09,
                            z + d + 0.09,
                        );
                    }
                }
            }
        }
    }
}

function tea(m: ReturnType<typeof builder>) {
    // Profiles begin and end on the axis, including the cups' interior bowls.
    function vessel(
        x: number,
        y: number,
        profile: [number, number, number[]?][],
        segments: number = 40,
    ) {
        let previous;
        for (const [r, z, color = ivory] of profile) {
            const row =
                r === 0
                    ? [[x, y, z]]
                    : Array.from({ length: segments }, (_, i) => {
                          const a = (tau * i) / segments;
                          return [x + r * Math.cos(a), y + r * Math.sin(a), z];
                      });
            if (previous) m.join(color, previous, row);
            previous = row;
        }
    }

    function tube(y: number, path: number[][], hollow: boolean = false) {
        const n = 16;
        const frames = path.map(([x, z, r], i) => {
            const a = path[Math.max(0, i - 1)],
                b = path[Math.min(path.length - 1, i + 1)];
            const dx = b[0] - a[0],
                dz = b[1] - a[1],
                d = Math.hypot(dx, dz);
            return (scale: number) =>
                Array.from({ length: n }, (_, j) => {
                    const u = r * scale * Math.cos((tau * j) / n);
                    return [
                        x + (u * dz) / d,
                        y + r * scale * Math.sin((tau * j) / n),
                        z - (u * dx) / d,
                    ];
                });
        });
        const outer = frames.map((f) => f(1));
        for (let i = 1; i < outer.length; i++)
            m.join(ivory, outer[i - 1], outer[i]);
        if (hollow) {
            const inner = frames.map((f) => f(0.65));
            m.join(indigo, outer[outer.length - 1], inner[inner.length - 1]);
            for (let i = inner.length - 1; i > 0; i--)
                m.join(ivory, inner[i], inner[i - 1]);
            m.join(ivory, inner[0], outer[0]);
        } else {
            m.join(ivory, [[path[0][0], y, path[0][1]]], outer[0]);
            m.join(ivory, outer[outer.length - 1], [
                [path[path.length - 1][0], y, path[path.length - 1][1]],
            ]);
        }
    }

    vessel(0, 32, [
        [0, 0],
        [35, 0],
        [38, 3],
        [39, 6, indigo],
        [47, 11],
        [56, 22],
        [63, 38],
        [65, 50],
        [64, 60],
        [61, 71],
        [55, 81],
        [46, 89],
        [36, 93],
        [36, 97, indigo],
        [0, 97],
    ]);
    vessel(0, 32, [
        [0, 96],
        [37, 96],
        [39, 98, indigo],
        [35, 100],
        [24, 105],
        [9, 107],
        [5, 110],
        [7, 112],
        [8, 115, indigo],
        [7, 118],
        [4, 120],
        [0, 120],
    ]);
    tube(
        32,
        [
            [48, 39, 15],
            [65, 45, 14],
            [78, 56, 12],
            [87, 71, 10],
            [94, 81, 8],
            [105, 88, 9],
        ],
        true,
    );
    tube(32, [
        [-46, 81, 5.5],
        [-63, 88, 6],
        [-77, 86, 6],
        [-85, 75, 6],
        [-86, 61, 6],
        [-82, 49, 6],
        [-72, 38, 6],
        [-56, 31, 5.5],
    ]);
    for (const [x, y] of [
        [-58, -76],
        [61, -73],
    ]) {
        vessel(x, y, [
            [0, 0],
            [23, 0],
            [27, 1],
            [42, 3],
            [51, 6],
            [52, 7, indigo],
            [51, 8],
            [43, 7],
            [30, 4],
            [18, 3],
            [0, 3],
        ]);
        vessel(x, y, [
            [0, 3],
            [19, 3],
            [20, 5],
            [20, 7, indigo],
            [24, 10],
            [29, 16],
            [33, 24],
            [36, 34],
            [38, 46],
            [38, 49, indigo],
            [36, 49],
            [35, 44],
            [32, 31],
            [27, 20],
            [21, 14],
            [15, 12],
            [0, 12],
        ]);
        tube(y, [
            [x + 34, 40, 3],
            [x + 43, 43, 3],
            [x + 49, 39, 3],
            [x + 49, 33, 3],
            [x + 46, 27, 3],
            [x + 40, 23, 3],
            [x + 32, 22, 3],
        ]);
    }
}

const makers = { cube, ruler, tea };

export function referenceMeshes(
    type: string,
    lengthCm: number = defaultRulerCm,
): ReferenceMesh[] {
    if (!Object.hasOwn(makers, type)) return [];
    if (type === 'ruler' && lengthCm !== defaultRulerCm) {
        if (
            !Number.isFinite(lengthCm) ||
            lengthCm <= 0 ||
            lengthCm > maxRulerCm
        )
            throw Error('Invalid ruler length.');
        const m = builder();
        ruler(m, lengthCm);
        return m.finish();
    }
    if (!cache.has(type)) {
        const m = builder();
        makers[type as keyof typeof makers](m, lengthCm);
        cache.set(type, m.finish());
    }
    return cache.get(type)!;
}
