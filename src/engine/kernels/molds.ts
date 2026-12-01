import type {
    FabricationPart,
    MoldKit,
    MoldSettings,
    Rows,
    Triangles,
    Vector,
} from '../types';
import { cross, sub } from './ceramic';
import { boredFace, linerSockets } from './linerKeys';
import { refinePatch } from './meshQuality';
import { clipVase, flip, mapped, planar } from './moldMesh';
import { prismJoints } from './prismJoints';
import {
    checkPullDirection,
    sectorTriangles,
    surfaceTriangles,
} from './pullClearance';
import { reservoirJoint } from './reservoir';
import { clippedNormals, shadedGeometry } from './surfaceShading';

const TAU = 2 * Math.PI;

const sequence = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);

const mod = (a: number) => ((a % TAU) + TAU) % TAU;

function sectionData(rows: Rows) {
    const foot = rows[0],
        cx = foot.reduce((s, p) => s + p[0], 0) / foot.length,
        cy = foot.reduce((s, p) => s + p[1], 0) / foot.length;
    const sections = rows.map((row) => {
        const z = row.reduce((sum, p) => sum + p[2] / row.length, 0);
        const points = row.map(([x, y]) => [x - cx, y - cy]);

        const angle = (p: number[]) => mod(Math.atan2(p[1], p[0]));

        let sweep = 0;
        for (let i = 0; i < points.length; i++)
            sweep += mod(
                angle(points[(i + 1) % points.length]) - angle(points[i]),
            );
        if (
            Math.abs(sweep - TAU) > 0.001 ||
            points.some((p) => Math.hypot(...p) < 0.01)
        )
            throw Error(
                'A radial mold needs a single, counterclockwise outline around the base center at each height.',
            );
        const sortedPoints = points
            .map((p) => ({ p, a: angle(p) }))
            .sort((a, b) => a.a - b.a);
        return {
            z,
            points: sortedPoints,
            max: sortedPoints.reduce(
                (m, q) => Math.max(m, Math.hypot(...q.p)),
                0,
            ),
        };
    });
    if (sections.some((s, i) => i && s.z <= sections[i - 1].z))
        throw Error('Profile centers must rise from foot to rim.');

    const minZ = (row: Vector[]) =>
        row.reduce((v, p) => Math.min(v, p[2]), Infinity);

    const maxZ = (row: Vector[]) =>
        row.reduce((v, p) => Math.max(v, p[2]), -Infinity);

    const high = maxZ(rows[rows.length - 1]) + 8,
        slanted = maxZ(foot) - minZ(foot) > 1e-7;
    // The lower tool pulls vertically. Its contact surface must be a height
    // field over the foot; a planar tilted profile supplies that field exactly.
    const centerZ = sections[0].z;
    const normal = foot.reduce(
        (sum, p, i) => {
            const n = cross(
                sub(p, foot[0]),
                sub(foot[(i + 1) % foot.length], foot[0]),
            );
            return sum.map((v, k) => v + n[k]);
        },
        [0, 0, 0],
    );
    if (normal[2] <= 0)
        throw Error('The base needs a foot with positive projected area.');

    const footZ = (x: number, y: number) =>
        centerZ - ((x - cx) * normal[0] + (y - cy) * normal[1]) / normal[2];

    if (slanted && foot.some(([x, y, z]) => Math.abs(z - footZ(x, y)) > 1e-5))
        throw Error(
            'The bottom profile must lie in one plane for the shaped base insert.',
        );
    if (rows.some((row) => row.some(([x, y, z]) => z < footZ(x, y) - 1e-5)))
        throw Error(
            'The exterior dips below the foot plane. Downward base release could not be verified.',
        );
    if (rows.some((row) => maxZ(row) >= high))
        throw Error(
            'The exterior rises above the pouring collar. Raise the rim or reduce its tilt.',
        );
    const low = slanted ? minZ(foot) - 1 : foot[0][2];
    const moldRows = slanted
        ? [foot.map(([x, y]) => [x, y, low]), ...rows]
        : rows;
    return {
        sections,
        cx,
        cy,
        rows: moldRows,
        low,
        high,
        footZ,
        slanted,
        footTop: maxZ(foot),
    };
}

export function generateMolds(
    rows: Rows,
    settings: Partial<MoldSettings> = {},
    releaseMesh?: Triangles,
): MoldKit {
    const data = sectionData(rows);
    const first = settings.count || 2,
        last = settings.count || 12;
    for (let count = first; count <= last; count++) {
        try {
            return radialKit(data, { ...settings, count }, releaseMesh);
        } catch (error) {
            if (!(error instanceof ReleaseError) || count === last) throw error;
        }
    }
    throw new Error('No valid mold piece count.');
}

class ReleaseError extends Error {}

function blocked(message: string) {
    const error = new ReleaseError(message);
    return error;
}

function radialKit(
    data: ReturnType<typeof sectionData>,
    {
        wall = 20,
        tool = 3,
        count,
        clearance = 0.15,
        holeDiameter = 13.5,
    }: Partial<MoldSettings> & { count: number },
    releaseMesh?: Triangles,
) {
    if (!(wall >= 8 && tool >= 1 && clearance >= 0 && clearance <= 1))
        throw Error(
            'Use gypsum ≥ 8 mm, tooling ≥ 1 mm and key clearance 0–1 mm.',
        );
    const { sections, cx, cy, low, high, footZ, slanted } = data;
    const maxR = sections.reduce((m, s) => Math.max(m, s.max), 0),
        R = Math.max(maxR, sections[sections.length - 1].max + 5) + wall;
    const exterior = surfaceTriangles([
        ...data.rows,
        data.rows[data.rows.length - 1].map(([x, y]) => [x, y, high]),
    ]);
    let pieces = 0,
        phase = 0,
        cuts;
    for (let k = 0; k < 24; k++) {
        const start = (k * TAU) / (24 * count),
            step = TAU / count;
        const candidate = [];
        for (let i = 0; i < count; i++) {
            const a = start + i * step,
                mid = a + step / 2,
                dir = [Math.cos(mid), Math.sin(mid), 0];
            const cut = clipVase(data.rows, cx, cy, a, step, high);
            if (
                !cut ||
                !checkPullDirection(
                    releaseMesh
                        ? [
                              ...sectorTriangles(
                                  releaseMesh,
                                  [cx, cy, 0],
                                  a,
                                  step,
                              ),
                              ...cut.reservoir,
                          ]
                        : cut.faces,
                    releaseMesh ?? exterior,
                    dir,
                ).clear
            )
                break;
            candidate.push(cut);
        }
        if (candidate.length === count) {
            pieces = count;
            phase = start;
            cuts = candidate;
            break;
        }
    }
    if (!pieces || !cuts)
        throw blocked(
            'No radial pull direction cleared every sampled cavity face. Try more pieces or simplify the undercut.',
        );
    const step = TAU / pieces,
        baseHeight = wall * 0.7;
    const sides = pieces <= 3 ? 6 : pieces <= 5 ? 2 * pieces : pieces;
    const flatsPerPiece = sides / pieces,
        facetAngle = TAU / sides;
    const vertexScale = 1 / Math.cos(facetAngle / 2);
    const parts: FabricationPart[] = [],
        forms: FabricationPart[] = [],
        baseFace = [],
        baseSheet = [],
        baseHoles = [],
        baseRim = [],
        up = [0, 0, 1];
    const multiple = 4 * flatsPerPiece;
    const segments =
        multiple *
        Math.ceil(
            Math.max(16, step / Math.min(0.12, Math.sqrt(0.6 / R))) / multiple,
        );
    const bore = holeDiameter / 2;
    if (!Number.isFinite(bore) || bore <= 0)
        throw Error('Enter a positive retainer hole diameter.');
    const A =
        (sections[0].max + (slanted ? tool + 0.25 : 0.25)) /
        Math.cos(step / (2 * segments));
    if (R - A < 2 * bore + 1)
        throw Error(
            'Increase the gypsum wall or reduce the retainer hole diameter to leave material around the holes.',
        );

    const at = (r: number, a: number, z: number) => [
        cx + r * Math.cos(a),
        cy + r * Math.sin(a),
        z,
    ];

    const item = (
        name: string,
        triangles: Triangles,
        direction: Vector,
        release: Vector = direction,
    ): FabricationPart => ({
        name,
        triangles,
        direction,
        release,
    });

    function arc(
        r: number,
        start: number,
        z: number,
        polygon: boolean = false,
    ) {
        const first = Math.round((start - phase) / step) * segments;
        return Array.from({ length: segments + 1 }, (_, i) => {
            const index = (first + i) % (segments * pieces),
                angle = phase + (step * index) / segments;
            const perFlat = segments / flatsPerPiece;
            const localAngle = facetAngle * ((index % perFlat) / perFlat - 0.5);
            // R is the distance to a flat. The corners rotate with the release planes.
            return at(polygon ? r / Math.cos(localAngle) : r, angle, z);
        });
    }

    function bridge(a: Vector[], b: Vector[]) {
        const out = [];
        for (let i = 1; i < a.length; i++)
            out.push([a[i - 1], b[i - 1], b[i]], [a[i - 1], b[i], a[i]]);
        return out;
    }

    function disk(points: Vector[], center: Vector) {
        return refinePatch(
            points.slice(1).map((p, i) => [center, points[i], p]),
        );
    }

    // Split along the radial diameter of the socket. Each half is a simple
    // polygon whose semicircular boundary is shared with the tapered bore.
    function socket(inner: Vector[], outer: Vector[], center: Vector) {
        const [x, y, z] = center,
            mid = (outer.length - 1) / 2;
        const axis = Math.atan2(y - cy, x - cx);

        const ring = (r: number, h: number) =>
            Array.from({ length: 32 }, (_, i) =>
                atSocket(r, axis + (TAU * i) / 32, h),
            );

        function atSocket(r: number, a: number, h: number) {
            return [x + r * Math.cos(a), y + r * Math.sin(a), z + h];
        }

        const inside = ring(bore, 0);
        const before = [
            ...outer.slice(0, mid + 1),
            inside[0],
            ...inside.slice(16).reverse(),
            ...inner.slice(0, mid + 1).reverse(),
        ];
        const after = [
            ...outer.slice(mid),
            ...inner.slice(mid).reverse(),
            ...inside.slice(0, 17).reverse(),
        ];
        const flat = [...planar(before, up), ...planar(after, up)];
        return flat;
    }

    function band(
        inner: Vector[],
        outer: Vector[],
        centers: { index: number; p: Vector }[],
    ) {
        const out = [];
        const angularRadius = Math.asin(bore / ((A + R) / 2));
        const half = Math.max(
            1,
            Math.floor((angularRadius * segments) / step) + 1,
            Math.floor(segments * 0.1),
        );
        if (
            half > centers[0].index ||
            (Math.sin((step * centers[0].index) / segments) * (A + R)) / 2 <=
                bore + 0.3
        )
            throw Error(
                'Retainer holes are too close to the radial cuts. Reduce their diameter or use fewer sectors.',
            );
        for (let i = 0; i < segments;) {
            const station = centers.find((c) => c.index - half === i);
            if (!station) {
                out.push(
                    ...bridge(inner.slice(i, i + 2), outer.slice(i, i + 2)),
                );
                i++;
                continue;
            }
            const next = i + 2 * half;
            const patch = socket(
                inner.slice(i, next + 1),
                outer.slice(i, next + 1),
                station.p,
            );
            out.push(...patch);
            i = next;
        }
        return out;
    }

    function spun(center: Vector, profile: number[][], n: number = 32) {
        const rings = profile.map(([r, z]) =>
            sequence(n).map((t) => [
                center[0] + r * Math.cos(TAU * (t % 1)),
                center[1] + r * Math.sin(TAU * (t % 1)),
                center[2] + z,
            ]),
        );
        const faces = [];
        for (let i = 0; i < rings.length; i++)
            faces.push(
                ...flip(bridge(rings[i], rings[(i + 1) % rings.length])),
            );
        return faces.filter(
            ([a, b, c]) => Math.hypot(...cross(sub(b, a), sub(c, a))) > 1e-9,
        );
    }

    const baseVertices = Array.from({ length: sides }, (_, i) =>
        at(R * vertexScale, phase + i * facetAngle, low - baseHeight),
    );
    const baseJoints = prismJoints(baseVertices, tool, low);
    const collarRing = data.rows[data.rows.length - 1].map(([x, y]) => [
        x,
        y,
        high,
    ]);
    const skin = shadedGeometry([...data.rows, collarRing], null);
    const additionalForms = [],
        insertFace = [],
        insertRim = [],
        puckFaces: Triangles = [];
    for (let k = 0; k < pieces; k++) {
        const firstForm = forms.length,
            firstExtra = additionalForms.length;
        const start = phase + k * step,
            end = start + step,
            mid = start + step / 2,
            dir = [Math.cos(mid), Math.sin(mid), 0];
        const cut = cuts[k];
        const outer = arc(R, start, low, true),
            inner = arc(A, start, low),
            top = arc(R, start, high, true);
        const fractions =
            (Math.sin(step / 4) * (A + R)) / 2 > bore + 0.3
                ? [0.25, 0.75]
                : [0.5];
        const stations = fractions.map((f) => ({
            index: segments * f,
            p: at((A + R) / 2, start + step * f, low),
        }));
        const innerFloor = planar(
            [...inner, ...cut.foot.slice().reverse()],
            up,
        );
        const floor = innerFloor.concat(bridge(inner, outer));
        const perforated = band(inner, outer, stations);
        const ceiling = planar([...top, ...cut.rim.slice().reverse()], up);
        // Share the vertical subdivisions with both end panels.
        const heightSteps = Math.max(
            1,
            Math.min(128, Math.ceil((high - low) / ((R * step) / segments))),
        );
        const outerRows = sequence(heightSteps).map((t) =>
            arc(R, start, low + t * (high - low), true),
        );
        outerRows[0] = outer;
        outerRows[heightSteps] = top;
        const outerFace = outerRows
            .slice(1)
            .flatMap((row, i) => flip(bridge(outerRows[i], row)));
        const seams = [cut.left, cut.right].map((line, i) => {
            const j = i ? segments : 0,
                a = i ? end : start,
                d = i ? 1 : -1,
                normal = [-Math.sin(a) * d, Math.cos(a) * d, 0];
            const edge = outerRows.map((row) => row[j]).reverse();
            const face = planar([...line, ...edge, inner[j]], normal);
            return { face, normal };
        });
        const name = 'side-' + String(k + 1).padStart(2, '0');
        parts.push(
            item(
                name,
                [
                    ...flip(cut.faces),
                    ...outerFace,
                    ...flip(floor),
                    ...ceiling,
                    ...seams[0].face,
                    ...seams[1].face,
                ],
                dir,
            ),
        );
        // The clipped skin includes the foot-to-floor skirt on tilted designs.
        // Closing it on the two radial planes gives one insert with no internal foot seam.
        const axisLow = [cx, cy, low],
            axisHigh = [cx, cy, high];
        const vertices = [
            axisLow,
            ...Array.from(
                { length: flatsPerPiece + 1 },
                (_, i) => outer[(i * segments) / flatsPerPiece],
            ),
        ];
        const joints = prismJoints(vertices, tool, high);
        const depth = Math.min(6, (high - low) / 3);
        const joint = reservoirJoint(
            cut,
            axisLow,
            axisHigh,
            sections[sections.length - 1].z,
            joints.landing,
            depth,
            seams,
        );
        const lower = linerSockets(
            axisLow,
            cut.foot,
            [axisLow, ...inner],
            depth,
            -1,
            cut.faces,
        );
        const sector: Triangles = [
            ...cut.body,
            ...joint.bodyClosure,
            ...lower.faces,
        ];
        sector.skinNormals = clippedNormals(
            skin,
            cut.body,
            cut.sourceFaces,
            false,
        );
        parts[parts.length - 1].triangles.skinNormals = clippedNormals(
            skin,
            cut.body,
            cut.sourceFaces,
            true,
        );
        const liner = item(
            name + '-liner',
            sector,
            dir,
            dir.map((v) => -v),
        );
        // Rotate the first cut face onto the print bed, preserving handedness.
        const cs = Math.cos(start),
            sn = Math.sin(start);
        Object.defineProperty(liner, 'printTriangles', {
            get: () =>
                mapped(sector, ([x, y, z]) => [
                    z - low,
                    (x - cx) * cs + (y - cy) * sn,
                    Math.max(0, (y - cy) * cs - (x - cx) * sn),
                ]),
        });
        forms.push(liner);
        const baseCenter = disk(inner, axisLow);
        const floorLand = boredFace([axisLow, ...inner], lower.holes).concat(
            perforated,
        );
        const holes = stations.map((s) => ({ center: s.p, r: bore }));
        baseHoles.push(...holes);
        forms.push(
            joints.floor(name + '-floor', floorLand, dir, [
                ...holes,
                ...lower.holes,
            ]),
        );
        for (let f = 0; f < flatsPerPiece; f++) {
            const id =
                name + '-outer' + (flatsPerPiece > 1 ? '-' + (f + 1) : '');
            (f ? additionalForms : forms).push(joints.wall(f + 1, id, dir));
        }
        forms.push(
            joints.wall(0, name + '-left', dir),
            joints.wall(vertices.length - 1, name + '-right', dir),
        );
        if (slanted) {
            const topFoot = cut.foot.map(([x, y]) => [x, y, footZ(x, y)]);
            const sides = flip(bridge(cut.foot, topFoot)),
                top = disk(topFoot, [cx, cy, footZ(cx, cy)]);
            puckFaces.push(
                ...sides,
                ...top,
                ...flip(disk(cut.foot, [cx, cy, low])),
            );
            insertFace.push(...innerFloor, ...sides, ...top);
            insertRim.push(...inner.slice(0, -1));
        }
        baseFace.push(...baseCenter, ...bridge(inner, outer));
        if (!slanted) baseSheet.push(...baseCenter);
        baseSheet.push(...perforated);
        baseRim.push(...outer.slice(0, -1));
        for (let f = 0; f < flatsPerPiece; f++) {
            const id =
                'base-rim-' +
                (k + 1) +
                (flatsPerPiece > 1 ? '-' + (f + 1) : '');
            (f ? additionalForms : forms).push(
                baseJoints.wall(k * flatsPerPiece + f, id, [0, 0, -1], true),
            );
        }
        // Keep saved visibility and clone references attached to their original parts.
        forms.slice(firstForm).forEach((p, i) => (p.formIndex = 10 * k + i));
        additionalForms
            .slice(firstExtra)
            .forEach(
                (p, i) =>
                    (p.formIndex =
                        10 * pieces +
                        2 +
                        k * (2 * (flatsPerPiece - 1) + 4) +
                        i),
            );
        const frame = joints.frame(name + '-top-frame', dir, joint.holes);
        frame.formIndex = 2000 + k;
        const reservoir = item(
            name + '-reservoir',
            joint.reservoir,
            dir,
            [0, 0, 1],
        );
        reservoir.formIndex = 3000 + k;
        Object.defineProperty(reservoir, 'printTriangles', {
            get: () =>
                mapped(reservoir.triangles, ([x, y, z]) => [
                    x - cx,
                    cy - y,
                    high - z,
                ]),
        });
        additionalForms.push(frame, reservoir);
    }
    const down = [0, 0, -1];

    // Use a single fan on each flat back, without imprinting the socket grid there.
    function backed(face: Triangles, bound: Vector[], z: number) {
        const back = bound.map((p) => [p[0], p[1], z]),
            closed = (a: Vector[]) => [...a, a[0]];

        const mesh = [...face, ...flip(disk(closed(back), [cx, cy, z]))];
        for (let i = 0; i < bound.length; i++) {
            const j = (i + 1) % bound.length;
            mesh.push(
                [bound[j], bound[i], back[i]],
                [bound[j], back[i], back[j]],
            );
        }
        return mesh;
    }

    parts.push(item('base', backed(baseFace, baseRim, low - baseHeight), down));
    const baseLand = mapped(baseSheet, ([x, y]) => [x, y, low - baseHeight]);
    const baseFloor = baseJoints.floor(
        'base-pattern-floor',
        baseLand,
        down,
        baseHoles,
    );
    baseFloor.release = up;
    forms.push(baseFloor);
    const center = [cx, cy, high],
        gap = Math.max(0.25, clearance),
        collar = R + gap;
    // The collar follows the same polygon as the plaster, including its seam phase.
    const collarFaces = spun(
        center,
        [
            [collar, -5],
            [collar + tool, -5],
            [collar + tool, tool],
            [R - wall * 0.22, tool],
            [R - wall * 0.22, 0],
            [collar, 0],
        ].map(([apothem, z]) => [apothem * vertexScale, z]),
        sides,
    );
    const cs = Math.cos(phase),
        sn = Math.sin(phase);
    forms.push(
        item(
            'top-alignment-collar',
            mapped(collarFaces, ([x, y, z]) => [
                cx + (x - cx) * cs - (y - cy) * sn,
                cy + (x - cx) * sn + (y - cy) * cs,
                z,
            ]),
            up,
        ),
    );
    forms[forms.length - 2].formIndex = 10 * pieces;
    forms[forms.length - 1].formIndex = 10 * pieces + 1;
    if (slanted) {
        const puck = item('base-puck', puckFaces, down);
        Object.defineProperty(puck, 'printTriangles', {
            get: () =>
                mapped(puckFaces, ([x, y, z]) => [x - cx, y - cy, z - low]),
        });
        parts.push(puck);

        // A separate open pattern can also cast the puck in gypsum. Fill to the
        // lip to leave a planar bonding surface matching the finished base plate.
        const invert = ([x, y, z]: Vector) => [x, y, 2 * low - baseHeight - z];

        const rim = insertRim.map(invert),
            seat = rim.map(([x, y, z]) => [x, y, z - tool]);
        const lip = Math.min(tool, (R - A) / 2 - bore - 0.25);
        const flange = seat.map(([x, y, z]) => [
            cx + (x - cx) * (1 + lip / A),
            cy + (y - cy) * (1 + lip / A),
            z,
        ]);

        const closed = (ring: Vector[]) => [...ring, ring[0]];

        const shoulder = [
            ...flip(bridge(closed(seat), closed(rim))),
            ...bridge(closed(seat), closed(flange)),
        ];
        const bed = low - baseHeight - (data.footTop - low) - 2 * tool;
        const pattern = backed(
            [...mapped(insertFace, invert), ...shoulder],
            flange,
            bed,
        );
        // A flush blank closes the same aperture when casting a flat base for
        // the separately printed or cast glue-on puck.
        const z = low - baseHeight,
            blankBed = z - 2 * tool;
        const blank = item(
            'base-floor-blank',
            backed(
                [...disk(closed(rim), [cx, cy, z]), ...shoulder],
                flange,
                blankBed,
            ),
            down,
            up,
        );
        Object.defineProperty(blank, 'printTriangles', {
            get: () =>
                mapped(blank.triangles, ([x, y, z]) => [
                    x - cx,
                    y - cy,
                    z - blankBed,
                ]),
        });
        blank.formIndex = 1001;
        const insert = item('base-foot-pattern', pattern, down, up);
        // Turning the cast base over is a rotation, not a reflection. Mirror the
        // in-plane coordinate about the first seam to preserve the foot's handedness.
        Object.defineProperty(insert, 'printTriangles', {
            get: () =>
                flip(
                    mapped(pattern, ([x, y, z]) => [
                        (x - cx) * cs + (y - cy) * sn,
                        (x - cx) * sn - (y - cy) * cs,
                        z - bed,
                    ]),
                ),
        });
        insert.formIndex = 1000;
        additionalForms.push(insert, blank);
    }
    forms.push(...additionalForms);
    return {
        parts,
        forms,
        pieces,
        sides,
        tool,
        holeDiameter,
        R,
        center: [cx, cy],
        low,
        high,
        baseHeight,
    };
}
