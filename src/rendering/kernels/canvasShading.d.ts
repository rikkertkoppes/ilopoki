import type { Face, RenderMesh } from '../types';

export function canvasFaces(
    context: CanvasRenderingContext2D,
    item: RenderMesh,
    project: (p: number[]) => number[],
    sx: number,
    sy: number,
    se: number,
    ce: number,
): Face[];
