import { expect, it } from 'vitest';

import reference from './fixtures/unionProject.json';
import { checkPullDirection, checkRadialSplit } from './kernels/pullClearance';
import { unionTriangles } from './kernels/union';
import { readProject } from './project';
import type { Triangles } from './types';

const face: Triangles = [
    [
        [0, 0, 0],
        [1, 0, 0],
        [0, 1, 0],
    ],
];

it('allows a single contact and shared-edge triangulation', () => {
    const square: Triangles = [
        ...face,
        [
            [1, 0, 0],
            [1, 1, 0],
            [0, 1, 0],
        ],
    ];
    expect(checkPullDirection(square, square, [0, 0, 1]).clear).toBe(true);
    expect(checkPullDirection(face, [...face, ...face], [0, 0, 1]).clear).toBe(
        true,
    );
});

it('ignores a back surface behind the starting contact and tangential contact', () => {
    const behind = face.map((t) => t.map(([x, y]) => [x, y, -1]));
    expect(
        checkPullDirection(face, [...face, ...behind], [0, 0, 1]).clear,
    ).toBe(true);
    const tangent: Triangles = [
        [
            [0, 0, 0],
            [1, 0, 0],
            [0, 0, 1],
        ],
    ];
    expect(
        checkPullDirection(face, [...face, ...tangent], [0, 0, 1]).clear,
    ).toBe(true);
});

it('finds a small remote blocker missed by centroid and vertex rays', () => {
    const blocker: Triangles = [
        [
            [0.1, 0.1, 2],
            [0.12, 0.1, 2],
            [0.1, 0.12, 2],
        ],
    ];
    expect(checkPullDirection(face, [...face, ...blocker], [0, 0, 1])).toEqual({
        clear: false,
        reason: 'occluded',
    });
    expect(checkPullDirection(face, [...face, ...blocker], [0, 0, -1])).toEqual(
        { clear: false, reason: 'backFacing' },
    );
});

it('checks blockers outside the sector, not just self-overlap', () => {
    expect(
        checkRadialSplit(
            [
                [
                    [1, -1, 0],
                    [1, 1, 0],
                    [1, 0, 1],
                ],
                [
                    [2, -1, 0],
                    [2, 1, 0],
                    [2, 0, 1],
                ],
            ],
            [0, 0, 0],
            2,
            -Math.PI / 2,
        ).clear,
    ).toBe(false);
});

it('accepts the supplied watering can split along ZX with pulls in ±Y', () => {
    const mesh = unionTriangles(
        readProject(JSON.stringify(reference)).roots[0],
    );
    expect(checkRadialSplit(mesh, [0, 0, 0], 2, 0)).toEqual({ clear: true });
});
