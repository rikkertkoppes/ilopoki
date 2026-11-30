import { compile, signature } from '../compile';

function walk(n, visit) {
    visit(n);
    for (const child of n.children) walk(child, visit);
}

function deviation(a, b, p, t) {
    return Math.hypot(
        p[0] - a[0] - (b[0] - a[0]) * t,
        p[1] - a[1] - (b[1] - a[1]) * t,
        p[2] - a[2] - (b[2] - a[2]) * t,
    );
}

// Test the chord at three interior points so inflections at the midpoint survive.
function refine(seeds, curves, depth) {
    const result = [seeds[0]];

    function interval(a, b, left, right, remaining) {
        if (remaining) {
            const m = (a + b) / 2,
                mid = curves.map((c) => c.f(m));
            const split = curves.some(
                ({ f, tolerance }, i) =>
                    deviation(left[i], right[i], mid[i], 0.5) > tolerance ||
                    [0.25, 0.75].some(
                        (t) =>
                            deviation(
                                left[i],
                                right[i],
                                f(a + (b - a) * t),
                                t,
                            ) > tolerance,
                    ),
            );
            if (split) {
                interval(a, m, left, mid, remaining - 1);
                interval(m, b, mid, right, remaining - 1);
                return;
            }
        }
        result.push(b);
    }

    let left = curves.map((c) => c.f(seeds[0]));
    for (let i = 1; i < seeds.length; i++) {
        const right = curves.map((c) => c.f(seeds[i]));
        interval(seeds[i - 1], seeds[i], left, right, depth);
        left = right;
    }
    return result;
}

function curveTest(f, precision = 1) {
    const low = [Infinity, Infinity, Infinity],
        high = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i <= 16; i++)
        f(i / 16).forEach((x, k) => {
            low[k] = Math.min(low[k], x);
            high[k] = Math.max(high[k], x);
        });
    return {
        f,
        tolerance:
            precision *
            Math.max(
                0.002,
                0.0004 * Math.max(...high.map((x, k) => x - low[k])),
            ),
    };
}

function addCorners(knots, c) {
    if (c.type !== 'polygon') return;
    for (let i = 0; i < c.n; i++) {
        const u = i / c.n - (c.phase ?? 0);
        knots.add(u - Math.floor(u));
    }
}

export function angularSamples(n, precision = 1) {
    let frequency = 1;
    const tests = [],
        corners = new Set();
    walk(n, (c) => {
        if ((c.type === 'sine' || c.type === 'triangular') && c.amplitude !== 0)
            frequency = Math.max(frequency, c.frequency);
        addCorners(corners, c);
        if (signature(c) === 'Curve')
            tests.push(curveTest(compile(c), precision));
    });
    const base = Math.min(8192, Math.max(16, 4 * frequency));
    for (let i = 0; i <= base; i++) corners.add(i / base);
    const seeds = [...corners]
        .sort((a, b) => a - b)
        .filter((v, i, a) => !i || v - a[i - 1] > 1e-13 || v === 1);
    return refine(
        seeds,
        tests,
        Math.max(0, Math.floor(Math.log2(8192 / (seeds.length - 1)))),
    ).slice(0, -1);
}

export function surfaceRows(n, us, precision = 1) {
    const f = compile(n),
        knots = new Set([0, 1]);
    walk(n, (c) => {
        if (c.type === 'loft')
            for (let j = 1; j < c.children.length - 1; j++)
                knots.add(j / (c.children.length - 1));
    });
    walk(n, (c) => {
        if (c.type !== 'lathe') return;
        let count = 16;
        walk(c.children[1], (p) => {
            addCorners(knots, p);
            if (p.type === 'sine' || p.type === 'triangular')
                count = Math.max(count, 4 * p.frequency);
        });
        count = Math.min(
            count,
            Math.max(16, Math.min(512, Math.floor(360000 / us.length) - 1)),
        );
        for (let j = 1; j < count; j++) knots.add(j / count);
    });
    if (precision < 1) {
        // Even a linear loft can twist: its cylindrical sections vary between end rings.
        for (let j = 1; j < 32; j++) knots.add(j / 32);
    }
    const seeds = [...knots].sort((a, b) => a - b);
    const tests = Array.from({ length: Math.min(16, us.length) }, (_, i) => {
        const u = us[Math.floor((i * us.length) / Math.min(16, us.length))];
        return curveTest((v) => f(u, v), precision);
    });
    const maxRows = Math.max(
        1,
        Math.min(512, Math.floor(360000 / us.length) - 1),
    );
    const vs = refine(
        seeds,
        tests,
        Math.max(0, Math.floor(Math.log2(maxRows / (seeds.length - 1)))),
    );
    const rows = vs.map(() => Array(us.length));
    for (let i = 0; i < us.length; i++)
        for (let j = 0; j < vs.length; j++) rows[j][i] = f(us[i], vs[j]);
    return rows;
}
