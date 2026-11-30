import type { GeometryNode, Rows } from '../types';

export function angularSamples(
    node: GeometryNode,
    precision?: number,
): number[];
export function surfaceRows(
    node: GeometryNode,
    samples: number[],
    precision?: number,
): Rows;
