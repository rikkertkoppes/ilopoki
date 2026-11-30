'use client';
import { useEffect, useRef, useState } from 'react';

import { createViewport } from '@/rendering/createViewport';

import type { Studio } from './useStudio';

export function useViewport(studio: Studio) {
    const canvas = useRef<HTMLCanvasElement>(null);
    const layer = useRef<HTMLCanvasElement>(null);
    const renderer = useRef<ReturnType<typeof createViewport> | null>(null);
    const latest = useRef(studio);
    const [error, setError] = useState('');
    const [shift, setShift] = useState(false);
    const [mode, setMode] = useState<'orbit' | 'pan'>('orbit');
    useEffect(() => {
        latest.current = studio;
    }, [studio]);
    useEffect(() => {
        if (!canvas.current || !layer.current) return;
        try {
            const viewport = createViewport(canvas.current, layer.current, {
                select: (id, multiple) => latest.current.select(id, multiple),
                view: (view) => latest.current.setViewport(view),
                error: setError,
            });
            renderer.current = viewport;
            viewport.setView(latest.current.state.project.viewport);
            viewport.upload(
                latest.current.scene,
                latest.current.state.project.selection,
                latest.current.state.project.viewport.wire,
            );
            return () => {
                viewport.dispose();
                renderer.current = null;
            };
        } catch (error) {
            queueMicrotask(() =>
                setError(
                    'Could not initialize the 3D viewport: ' +
                        (error instanceof Error
                            ? error.message
                            : String(error)),
                ),
            );
        }
    }, []);
    useEffect(() => {
        renderer.current?.upload(
            studio.scene,
            studio.state.project.selection,
            studio.state.project.viewport.wire,
        );
    }, [
        studio.scene,
        studio.state.project.selection,
        studio.state.project.viewport.wire,
    ]);
    useEffect(() => {
        renderer.current?.setView(studio.state.project.viewport);
    }, [studio.state.project.viewport]);
    useEffect(() => {
        if (studio.fitRequest) renderer.current?.fit();
    }, [studio.fitRequest]);
    useEffect(() => {
        renderer.current?.setMode(mode);
    }, [mode]);
    useEffect(() => {
        function key(event: KeyboardEvent) {
            if (event.key === 'Shift') setShift(event.type === 'keydown');
        }

        function reset() {
            setShift(false);
        }

        window.addEventListener('keydown', key);
        window.addEventListener('keyup', key);
        window.addEventListener('blur', reset);
        return () => {
            window.removeEventListener('keydown', key);
            window.removeEventListener('keyup', key);
            window.removeEventListener('blur', reset);
        };
    }, []);
    const view = studio.state.project.viewport;
    const axes: [number, number, string, string][] = [
        [
            Math.cos(view.az),
            -Math.sin(view.az) * Math.sin(view.el),
            'X',
            '#ab6954',
        ],
        [
            Math.sin(view.az),
            Math.cos(view.az) * Math.sin(view.el),
            'Y',
            '#738665',
        ],
        [0, -Math.cos(view.el), 'Z', '#6b8290'],
    ];
    return {
        axes,
        canvas,
        layer,
        error,
        mode: shift ? 'pan' : mode,
        setMode,
        fit: () => renderer.current?.fit(),
        zoom: (factor: number) => renderer.current?.zoom(factor),
    };
}
