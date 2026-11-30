import type { RenderCurve, RenderMesh } from '../types';

export function createRenderer(
    canvas: HTMLCanvasElement,
    redraw: () => void,
): {
    upload(
        mesh: RenderMesh[],
        curves: RenderCurve[],
        selection: number[],
    ): void;
    draw(
        w: number,
        h: number,
        dpr: number,
        scale: number,
        sx: number,
        sy: number,
        se: number,
        ce: number,
        focus: number[],
        pan: number[],
        extent: number,
        wire: boolean,
    ): boolean;
    pick(x: number, y: number): number | null;
    dispose(): void;
} | null;
