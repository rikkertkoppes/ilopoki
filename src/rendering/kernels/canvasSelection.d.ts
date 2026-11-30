import type { Face, PickCurve } from '../types';

export function canvasSelection(): {
    render(
        ctx: CanvasRenderingContext2D,
        w: number,
        h: number,
        faces: Face[],
        curves: PickCurve[],
        selected: boolean,
    ): void;
    pick(x: number, y: number): number | null;
};
