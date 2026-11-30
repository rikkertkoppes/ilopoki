import type { DisplayMesh, Vector } from '@/engine';

export type RenderMesh = DisplayMesh & { selected?: boolean };
export interface RenderCurve {
    n: { id: number };
    pts: Vector[];
}
export interface Face {
    q: Vector[];
    z: number;
    col: string | CanvasGradient;
    id: number;
    selected?: boolean;
}
export interface PickCurve {
    id: number;
    lines: Vector[][];
}
