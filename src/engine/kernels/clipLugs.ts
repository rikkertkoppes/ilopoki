// Replace the edge caps of two touching panels with a matched pair of lugs.
// Each free end has a flat 2 mm leaf and 14 mm of unobstructed clip depth.
import { Vector } from '../types';
import { cross, dot, sub, unit } from './ceramic';

interface Contact {
    name: string;
    a: Vector;
    b: Vector;
    backA: Vector;
    backB: Vector;
    mesh: (Vector[] | null)[];
    index: number;
}
interface ContactPair {
    a: Contact;
    b: Contact;
}

const pointKey = (p: Vector) => p.map((v) => Math.round(v * 1e7)).join(',');

const add = (a: Vector, b: Vector, s: number = 1) =>
    a.map((v, i) => v + b[i] * s);

const middle = (a: Vector, b: Vector) => add(a, sub(b, a), 0.5);

const length = (v: Vector) => Math.hypot(...v);

const edgeKey = (a: Vector, b: Vector) =>
    [pointKey(a), pointKey(b)].sort().join('|');

export function clipFixture() {
    const caps = new Map<string, Contact[]>(),
        counts = new Map<string, number>();

    function record(name: string) {
        return (
            a: Vector,
            b: Vector,
            backA: Vector,
            backB: Vector,
            mesh: (Vector[] | null)[],
        ) => {
            const key = edgeKey(a, b);
            if (!caps.has(key)) caps.set(key, []);
            caps.get(key)!.push({
                name,
                a,
                b,
                backA,
                backB,
                mesh,
                index: mesh.length,
            });
        };
    }

    function join(first: string, second: string) {
        const edges = [];
        for (const pair of caps.values()) {
            const a = pair.find((c) => c.name === first),
                b = pair.find((c) => c.name === second);
            if (a && b) edges.push({ a, b });
        }
        if (!edges.length)
            throw Error(
                'Missing clip seam between ' + first + ' and ' + second + '.',
            );
        const nodes = new Map<string, ContactPair[]>();
        for (const edge of edges)
            for (const p of [edge.a.a, edge.a.b]) {
                const key = pointKey(p);
                if (!nodes.has(key)) nodes.set(key, []);
                nodes.get(key)!.push(edge);
            }
        let key = [...nodes].find(([, e]) => e.length === 1)?.[0];
        const path = [],
            points = [],
            dist = [0];
        let last: ContactPair | undefined;
        while (key) {
            const e: ContactPair | undefined = nodes
                .get(key)!
                .find((v) => v !== last);
            if (!e) break;
            const forward = pointKey(e.a.a) === key,
                p = forward ? e.a.a : e.a.b,
                q = forward ? e.a.b : e.a.a;
            if (!points.length) points.push(p);
            points.push(q);
            path.push(e);
            dist.push(dist[dist.length - 1] + length(sub(q, p)));
            key = pointKey(q);
            last = e;
        }
        if (path.length !== edges.length)
            throw Error(
                'Could not trace the clip seam between ' +
                    first +
                    ' and ' +
                    second +
                    '.',
            );
        const total = dist[dist.length - 1],
            count = Math.max(1, Math.min(path.length, Math.ceil(total / 85)));
        let next = 0,
            placed = 0;
        for (let s = 0; s < count; s++) {
            const center = (total * (s + 0.5)) / count;
            const half = Math.min(13, total / (count * 3));
            let i = next;
            while (i + 1 < path.length && dist[i + 1] < center - half) i++;
            if (i >= path.length) break;
            let j = i + 1;
            while (j < path.length && dist[j] < center + half) j++;
            build(
                path.slice(i, j),
                points.slice(i, j + 1),
                dist.slice(i, j + 1),
            );
            placed++;
            next = j;
            if (next >= path.length) break;
        }
        counts.set(first + ' / ' + second, placed);
    }

    function build(path: ContactPair[], points: Vector[], dist: number[]) {
        const first = points[0],
            last = points[points.length - 1],
            axis = unit(sub(last, first));

        function shift(c: Contact) {
            return sub(middle(c.backA, c.backB), middle(c.a, c.b));
        }

        const c = path[Math.floor(path.length / 2)];
        const a = unit(shift(c.a)),
            b = unit(shift(c.b));
        const sum = add(a, b);
        const out = unit(add(sum, axis, -dot(sum, axis)));
        let side = unit(cross(axis, out));
        if (dot(side, sub(a, b)) < 0) side = side.map((x) => -x);
        const center = middle(first, last);
        // Keep the straight jaws beyond the entire root, even on a curved panel.
        let reach = 0;
        for (const edge of path)
            for (const f of [edge.a, edge.b])
                for (const p of [f.backA, f.backB, f.a, f.b])
                    reach = Math.max(reach, dot(sub(p, center), out));
        const root = add(center, out, reach + 2);
        const width = Math.min(27, length(sub(last, first)));
        const lip = dist.map((d) =>
            add(
                root,
                axis,
                width *
                    ((d - dist[0]) / (dist[dist.length - 1] - dist[0]) - 0.5),
            ),
        );
        for (const [which, sign] of [
            ['a', 1],
            ['b', -1],
        ] as const) {
            const tri = path[0][which].mesh;

            const quad = (a: Vector, b: Vector, c: Vector, d: Vector) =>
                tri.push([a, b, c], [a, c, d]);

            for (let i = 0; i < path.length; i++) {
                const f = path[i][which],
                    forward = pointKey(f.a) === pointKey(points[i]);
                const j = forward ? i : i + 1,
                    k = forward ? i + 1 : i;
                const A = lip[j],
                    B = lip[k],
                    C = add(A, side, sign * 2),
                    D = add(B, side, sign * 2);
                const E = add(A, out, 14),
                    F = add(B, out, 14),
                    G = add(C, out, 14),
                    H = add(D, out, 14);
                // Keep indices stable until all seams have been processed.
                tri[f.index] = null;
                tri[f.index + 1] = null;
                // Both halves use the same diagonal on their common ruled face.
                if (forward) quad(f.b, f.a, A, B);
                else quad(f.a, A, B, f.b);
                quad(f.backA, f.backB, D, C);
                quad(B, A, E, F);
                quad(C, D, H, G);
                quad(F, E, G, H);
                if (j === 0 || j === path.length) {
                    quad(f.a, f.backA, C, A);
                    quad(A, C, G, E);
                }
                if (k === 0 || k === path.length) {
                    quad(f.backB, f.b, B, D);
                    quad(D, B, F, H);
                }
            }
        }
    }

    return { record, join, counts };
}
