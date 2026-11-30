import type { Scene, Vector, ViewState } from '@/engine';

import { camera, curvePoint, surfacePoint } from './camera';
import { canvasSelection } from './kernels/canvasSelection.js';
import { canvasFaces } from './kernels/canvasShading.js';
import { createRenderer } from './kernels/webglRenderer.js';
import type { PickCurve, RenderCurve, RenderMesh } from './types';

interface Callbacks {
    select: (id: number | null, multiple: boolean) => void;
    view: (view: ViewState) => void;
    error: (message: string) => void;
}

/** Drawing and camera gestures only. All surface and fabrication geometry comes from the engine. */
export function createViewport(
    canvas: HTMLCanvasElement,
    layer: HTMLCanvasElement,
    callbacks: Callbacks,
) {
    const context = canvas.getContext('2d');
    if (!context) throw Error('Canvas rendering is unavailable.');
    const ctx = context;
    const gpu = createRenderer(layer, schedule),
        software = canvasSelection();
    let view: ViewState = {
        az: 0.62,
        el: 0.24,
        zoom: 1,
        pan: [0, 0],
        focus: [0, 0, 74],
        span: 150,
        wire: false,
    };
    let frame = 0;
    let currentScene: Scene | null = null;
    let meshes: RenderMesh[] = [];
    let shadowBounds = new Map<number, Vector[]>();
    let curves: RenderCurve[] = [];
    let selection: number[] = [];
    let hardware = false;
    let mode: 'orbit' | 'pan' = 'orbit';
    let tap: { id: number; x: number; y: number } | null = null;
    let pivotPending = true;
    const fingers = new Map<number, Vector>();

    function currentCamera() {
        return camera(
            canvas.clientWidth,
            canvas.clientHeight,
            view.az,
            view.el,
            view.span,
            view.zoom,
            view.focus,
            view.pan,
        );
    }

    function schedule() {
        if (!frame)
            frame = requestAnimationFrame(() => {
                frame = 0;
                draw();
            });
    }

    function notify() {
        callbacks.view({ ...view, pan: [...view.pan], focus: [...view.focus] });
        schedule();
    }

    function draw() {
        const width = canvas.clientWidth,
            height = canvas.clientHeight;
        if (!width || !height) return;
        const d = Math.min(devicePixelRatio || 1, 2);
        if (
            canvas.width !== Math.round(width * d) ||
            canvas.height !== Math.round(height * d)
        ) {
            canvas.width = Math.round(width * d);
            canvas.height = Math.round(height * d);
        }
        ctx.setTransform(d, 0, 0, d, 0, 0);
        ctx.clearRect(0, 0, width, height);
        const { sx, sy, se, ce, s, project } = currentCamera();
        const below = view.el < 0;
        canvas.style.zIndex = below ? '1' : '0';
        layer.style.zIndex = below ? '0' : '1';

        function line(a: Vector, b: Vector, color: string, width = 1) {
            ctx.beginPath();
            ctx.moveTo(a[0], a[1]);
            ctx.lineTo(b[0], b[1]);
            ctx.strokeStyle = color;
            ctx.lineWidth = width;
            ctx.stroke();
        }

        function grid() {
            const step = 10 ** Math.floor(Math.log10(view.span / 5)),
                extent = step * 30;
            ctx.lineWidth = 0.8;
            for (const major of [false, true]) {
                ctx.beginPath();
                for (let i = -30; i <= 30; i++) {
                    if ((i % 5 === 0) !== major) continue;
                    const n = i * step;
                    for (const [start, end] of [
                        [
                            [n, -extent, 0],
                            [n, extent, 0],
                        ],
                        [
                            [-extent, n, 0],
                            [extent, n, 0],
                        ],
                    ]) {
                        const a = project(start),
                            b = project(end);
                        ctx.moveTo(a[0], a[1]);
                        ctx.lineTo(b[0], b[1]);
                    }
                }
                ctx.strokeStyle = major ? '#c0c6b977' : '#d1d4c959';
                ctx.stroke();
            }
        }

        if (!below) {
            grid();
            for (const [low, high] of shadowBounds.values()) {
                if (high[2] < 0 || (high[2] === 0 && low[2] < high[2]))
                    continue;
                const radius =
                    s * 0.58 * Math.max(high[0] - low[0], high[1] - low[1]);
                if (!(radius > 0 && Number.isFinite(radius))) continue;
                const [x, y] = project([
                    (low[0] + high[0]) / 2,
                    (low[1] + high[1]) / 2,
                    0,
                ]);
                ctx.save();
                ctx.translate(x, y);
                ctx.scale(1, Math.max(0.03, se));
                const gradient = ctx.createRadialGradient(
                    0,
                    0,
                    0,
                    0,
                    0,
                    radius,
                );
                gradient.addColorStop(0, '#42402a55');
                gradient.addColorStop(1, '#42402a00');
                ctx.fillStyle = gradient;
                ctx.fillRect(-radius, -radius, 2 * radius, 2 * radius);
                ctx.restore();
            }
        }
        const extent = Math.max(
            1,
            ...(currentScene?.bounds ?? [[0, 0, 0]]).flatMap((b) =>
                b.map((v, i) =>
                    Number.isFinite(v) ? Math.abs(v - view.focus[i]) * 4 : 1,
                ),
            ),
        );
        hardware =
            gpu?.draw(
                width,
                height,
                d,
                s,
                sx,
                sy,
                se,
                ce,
                view.focus,
                view.pan,
                extent,
                view.wire,
            ) ?? false;
        if (!hardware) {
            const faces = meshes
                .flatMap((mesh) =>
                    canvasFaces(ctx, mesh, project, sx, sy, se, ce),
                )
                .sort((a, b) => a.z - b.z);
            for (const face of faces) {
                ctx.beginPath();
                face.q.forEach((p, i) =>
                    i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]),
                );
                ctx.closePath();
                ctx.fillStyle = view.wire ? '#dfded1' : face.col;
                ctx.fill();
                ctx.strokeStyle = view.wire ? '#828978' : ctx.fillStyle;
                ctx.lineWidth = 0.78;
                ctx.stroke();
            }
            const picks: PickCurve[] = [];
            for (const curve of curves) {
                const projected = curve.pts.map(project),
                    lines = projected.map((p, i) => [
                        p,
                        projected[(i + 1) % projected.length],
                    ]);
                picks.push({ id: curve.n.id, lines });
                for (const [a, b] of lines)
                    line(
                        a,
                        b,
                        selection.includes(curve.n.id)
                            ? '#794a32'
                            : view.wire
                              ? '#007680'
                              : '#536650',
                        1.7,
                    );
            }
            software.render(
                ctx,
                width,
                height,
                faces,
                picks,
                meshes.some((m) => m.selected),
            );
        }
        if (below) grid();
    }

    function setView(next: ViewState) {
        view = next;
        schedule();
    }

    function upload(scene: Scene, ids: number[], wire: boolean) {
        currentScene = scene;
        selection = ids;
        view = { ...view, wire };
        meshes = scene.meshes.map((mesh) => ({
            ...mesh,
            selected:
                ids.includes(mesh.id) ||
                scene.generated.some(
                    (group) =>
                        ids.includes(group.id) &&
                        group.children.some((child) => child.id === mesh.id),
                ),
        }));
        curves = scene.curves.map((curve) => ({
            n: { id: curve.id },
            pts: curve.points,
        }));
        shadowBounds = new Map<number, Vector[]>();
        for (const mesh of meshes) {
            let box = shadowBounds.get(mesh.id);
            if (!box) {
                box = [
                    [Infinity, Infinity, Infinity],
                    [-Infinity, -Infinity, -Infinity],
                ];
                shadowBounds.set(mesh.id, box);
            }
            for (const row of mesh.triangles ?? mesh.rows ?? [])
                for (const point of row)
                    point.forEach((v, i) => {
                        const x = v + (mesh.offset?.[i] ?? 0);
                        box![0][i] = Math.min(box![0][i], x);
                        box![1][i] = Math.max(box![1][i], x);
                    });
        }
        gpu?.upload(meshes, curves, ids);
        schedule();
    }

    function selectionCenter() {
        const points: Vector[] = [];
        for (const mesh of meshes)
            if (mesh.selected)
                for (const row of mesh.triangles ?? mesh.rows ?? [])
                    for (const point of row)
                        points.push(
                            point.map((v, i) => v + (mesh.offset?.[i] ?? 0)),
                        );
        for (const curve of curves)
            if (selection.includes(curve.n.id)) points.push(...curve.pts);
        if (!points.length) return null;
        return [0, 1, 2].map((i) => {
            let min = Infinity,
                max = -Infinity;
            for (const p of points) {
                min = Math.min(min, p[i]);
                max = Math.max(max, p[i]);
            }
            return (min + max) / 2;
        });
    }

    function orbitPivot(x: number, y: number) {
        const camera = currentCamera(),
            id = (hardware ? gpu : software)?.pick(x, y);
        let point: Vector | null = null;
        if (id != null) {
            const curve = curves.find((c) => c.n.id === id);
            if (curve) point = curvePoint(curve.pts, camera, x, y);
            else
                for (const mesh of meshes)
                    if (mesh.id === id) {
                        const hit = surfacePoint(mesh, camera, x, y);
                        if (
                            hit &&
                            (!point ||
                                camera.project(hit)[2] >
                                    camera.project(point)[2])
                        )
                            point = hit;
                    }
        }
        point ??=
            selectionCenter() ??
            camera.world(camera.center[0], camera.center[1], 0);
        const projected = camera.project(point);
        view = {
            ...view,
            focus: point,
            pan: [
                projected[0] - camera.center[0],
                projected[1] - camera.center[1],
            ],
        };
    }

    function zoomAt(factor: number, x: number, y: number) {
        const old = view.zoom,
            zoom = Math.min(12, Math.max(0.12, old * factor)),
            ratio = zoom / old;
        view = {
            ...view,
            zoom,
            pan: [
                view.pan[0] +
                    (1 - ratio) * (x - canvas.clientWidth / 2 - view.pan[0]),
                view.pan[1] +
                    (1 - ratio) *
                        (y - canvas.clientHeight * 0.47 - view.pan[1]),
            ],
        };
    }

    function pointerDown(event: PointerEvent) {
        if (event.pointerType === 'mouse')
            canvas.focus({ preventScroll: true });
        tap =
            !fingers.size && event.button === 0
                ? { id: event.pointerId, x: event.clientX, y: event.clientY }
                : null;
        pivotPending = true;
        fingers.set(event.pointerId, [event.clientX, event.clientY]);
        canvas.setPointerCapture(event.pointerId);
    }

    function pointerMove(event: PointerEvent) {
        const previous = fingers.get(event.pointerId);
        if (!previous) return;
        if (tap && Math.hypot(event.clientX - tap.x, event.clientY - tap.y) < 5)
            return;
        tap = null;
        const p = [event.clientX, event.clientY],
            dx = p[0] - previous[0],
            dy = p[1] - previous[1],
            rect = canvas.getBoundingClientRect();
        if (fingers.size === 2) {
            const other = [...fingers].find(
                ([id]) => id !== event.pointerId,
            )![1];
            const d0 = Math.hypot(
                    previous[0] - other[0],
                    previous[1] - other[1],
                ),
                d1 = Math.hypot(p[0] - other[0], p[1] - other[1]);
            if (d0 > 0 && d1 > 0)
                zoomAt(
                    d1 / d0,
                    (previous[0] + other[0]) / 2 - rect.left,
                    (previous[1] + other[1]) / 2 - rect.top,
                );
            view = {
                ...view,
                pan: [view.pan[0] + dx / 2, view.pan[1] + dy / 2],
            };
        } else if (
            mode === 'pan' ||
            event.shiftKey ||
            event.buttons === 2 ||
            event.buttons === 4
        )
            view = { ...view, pan: [view.pan[0] + dx, view.pan[1] + dy] };
        else {
            if (pivotPending) {
                orbitPivot(previous[0] - rect.left, previous[1] - rect.top);
                pivotPending = false;
            }
            view = {
                ...view,
                az: view.az + dx * 0.009,
                el: Math.max(
                    -Math.PI / 2,
                    Math.min(Math.PI / 2, view.el + dy * 0.008),
                ),
            };
        }
        fingers.set(event.pointerId, p);
        notify();
    }

    function pointerUp(event: PointerEvent) {
        fingers.delete(event.pointerId);
        if (tap?.id !== event.pointerId) return;
        tap = null;
        const rect = canvas.getBoundingClientRect();
        callbacks.select(
            (hardware ? gpu : software)?.pick(
                event.clientX - rect.left,
                event.clientY - rect.top,
            ) ?? null,
            event.ctrlKey || event.metaKey || event.shiftKey,
        );
    }

    function cancel(event: PointerEvent) {
        fingers.delete(event.pointerId);
        tap = null;
    }

    function wheel(event: WheelEvent) {
        event.preventDefault();
        const rect = canvas.getBoundingClientRect();
        zoomAt(
            Math.exp(-event.deltaY * 0.0015),
            event.clientX - rect.left,
            event.clientY - rect.top,
        );
        notify();
    }

    function contextMenu(event: Event) {
        event.preventDefault();
    }

    canvas.addEventListener('pointerdown', pointerDown);
    canvas.addEventListener('pointermove', pointerMove);
    canvas.addEventListener('pointerup', pointerUp);
    canvas.addEventListener('pointercancel', cancel);
    canvas.addEventListener('lostpointercapture', cancel);
    canvas.addEventListener('wheel', wheel, { passive: false });
    canvas.addEventListener('contextmenu', contextMenu);
    const observer = new ResizeObserver(schedule);
    observer.observe(canvas);
    return {
        upload,
        setView,
        fit() {
            if (!currentScene || !Number.isFinite(currentScene.bounds[0][0]))
                return;
            const [low, high] = currentScene.bounds;
            view = {
                ...view,
                focus: low.map((v, i) => (v + high[i]) / 2),
                span: Math.max(1, ...high.map((v, i) => v - low[i])),
                zoom: 1,
                pan: [0, 0],
            };
            notify();
        },
        setMode(next: 'orbit' | 'pan') {
            mode = next;
        },
        zoom(factor: number) {
            const camera = currentCamera(),
                center = selectionCenter(),
                anchor = center ? camera.project(center) : camera.center;
            zoomAt(factor, anchor[0], anchor[1]);
            notify();
        },
        dispose() {
            cancelAnimationFrame(frame);
            observer.disconnect();
            gpu?.dispose();
            canvas.removeEventListener('pointerdown', pointerDown);
            canvas.removeEventListener('pointermove', pointerMove);
            canvas.removeEventListener('pointerup', pointerUp);
            canvas.removeEventListener('pointercancel', cancel);
            canvas.removeEventListener('lostpointercapture', cancel);
            canvas.removeEventListener('wheel', wheel);
            canvas.removeEventListener('contextmenu', contextMenu);
        },
    };
}
