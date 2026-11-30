import type { Face, PickCurve } from '../types';

// The canvas fallback uses the same painter order as the visible scene.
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
} {
    const ids = document.createElement('canvas'),
        mask = document.createElement('canvas'),
        edge = document.createElement('canvas');
    let owners: (number | null)[] = [];

    function render(
        ctx: CanvasRenderingContext2D,
        w: number,
        h: number,
        faces: Face[],
        curves: PickCurve[],
        selected: boolean,
    ) {
        for (const c of [ids, mask, edge]) {
            if (c.width !== w) c.width = w;
            if (c.height !== h) c.height = h;
        }
        const pick = ids.getContext('2d', { willReadFrequently: true }),
            matte = mask.getContext('2d');
        if (!pick || !matte) return;
        const indices = new Map<number, number>();
        owners = [null];

        function color(id: number) {
            if (!indices.has(id)) {
                indices.set(id, owners.length);
                owners.push(id);
            }
            const k = indices.get(id)!;
            return 'rgb(' + [k & 255, (k >> 8) & 255, (k >> 16) & 255] + ')';
        }

        for (const context of [pick, matte]) context.clearRect(0, 0, w, h);
        for (const f of faces) {
            for (const c of f.selected ? [pick, matte] : [pick]) {
                c.fillStyle = c === pick ? color(f.id) : '#ed812b';
                c.beginPath();
                f.q.forEach(([x, y], i) =>
                    i ? c.lineTo(x, y) : c.moveTo(x, y),
                );
                c.closePath();
                c.fill();
            }
        }
        for (const { id, lines } of curves) {
            pick.strokeStyle = color(id);
            pick.lineWidth = 6;
            pick.beginPath();
            for (const [p, q] of lines) {
                pick.moveTo(p[0], p[1]);
                pick.lineTo(q[0], q[1]);
            }
            pick.stroke();
        }
        if (!selected) return;
        const ring = edge.getContext('2d');
        if (!ring) return;
        ring.clearRect(0, 0, w, h);
        for (const [x, y] of [
            [-2, 0],
            [2, 0],
            [0, -2],
            [0, 2],
        ])
            ring.drawImage(mask, x, y);
        ring.globalCompositeOperation = 'destination-out';
        ring.drawImage(mask, 0, 0);
        ring.globalCompositeOperation = 'source-over';
        ctx.drawImage(edge, 0, 0);
    }

    function pick(x: number, y: number) {
        if (x < 0 || y < 0 || x >= ids.width || y >= ids.height) return null;
        const context = ids.getContext('2d');
        if (!context) return null;
        const [r, g, b, a] = context.getImageData(x, y, 1, 1).data;
        return (a && owners[r + 256 * g + 65536 * b]) || null;
    }

    return { render, pick };
}
