import { useEffect, useRef } from 'react';

import { type Studio, takesArguments } from './useStudio';

/** Long-press selection and dragging, leaving ordinary swipes available for scrolling. */
export function useTreeTouch(
    studio: Studio,
    multi: boolean,
    setMulti: (value: boolean) => void,
) {
    const panel = useRef<HTMLElement>(null);
    const latest = useRef({ studio, multi, setMulti });
    useEffect(() => {
        latest.current = { studio, multi, setMulti };
    }, [studio, multi, setMulti]);
    useEffect(() => {
        const element = panel.current;
        if (!element) return;
        let timer: ReturnType<typeof setTimeout> | undefined;
        let start: { id: number; x: number; y: number } | null = null;
        let held = false;
        let hover: HTMLElement | null = null;
        let action: 'inside' | 'before' | 'after' | null = null;

        function reset() {
            clearTimeout(timer);
            if (hover) delete hover.dataset.drop;
            start = null;
            hover = null;
            action = null;
        }

        function down(event: TouchEvent) {
            reset();
            held = false;
            if (
                event.touches.length !== 1 ||
                !(event.target instanceof Element) ||
                !event.target.closest('[data-select-object]')
            )
                return;
            const row = event.target.closest<HTMLElement>('[data-object-id]');
            if (!row) return;
            const touch = event.touches[0];
            start = {
                id: Number(row.dataset.objectId),
                x: touch.clientX,
                y: touch.clientY,
            };
            timer = setTimeout(() => {
                if (!start) return;
                held = true;
                const { studio, multi, setMulti } = latest.current;
                if (!multi) studio.select(start.id);
                else if (!studio.state.project.selection.includes(start.id))
                    studio.select(start.id, true);
                setMulti(true);
            }, 450);
        }

        function move(event: TouchEvent) {
            if (!start) return;
            if (event.touches.length !== 1) {
                reset();
                return;
            }
            const touch = event.touches[0];
            const moved =
                Math.hypot(touch.clientX - start.x, touch.clientY - start.y) >
                8;
            if (!held) {
                if (moved) reset();
                return;
            }
            event.preventDefault();
            if (!moved || start.id < 0) return;
            if (hover) delete hover.dataset.drop;
            hover =
                document
                    .elementFromPoint(touch.clientX, touch.clientY)
                    ?.closest<HTMLElement>(
                        '[data-object-id], [data-root-drop]',
                    ) ?? null;
            action = null;
            if (!hover || Number(hover.dataset.objectId) === start.id) return;
            if (hover.hasAttribute('data-root-drop')) {
                action = 'inside';
                hover.dataset.drop = action;
                return;
            }
            const target = latest.current.studio.all.find(
                (n) => n.id === Number(hover?.dataset.objectId),
            );
            if (!target || target.id < 0) return;
            const rect = hover.getBoundingClientRect();
            const fraction = (touch.clientY - rect.top) / rect.height;
            action =
                hover.dataset.argumentIndex !== undefined ||
                (takesArguments(target) && fraction > 0.28 && fraction < 0.72)
                    ? 'inside'
                    : fraction < 0.5
                      ? 'before'
                      : 'after';
            hover.dataset.drop = action;
            if (touch.clientY > innerHeight - 24) window.scrollBy(0, 16);
            else if (touch.clientY < 120) window.scrollBy(0, -16);
        }

        function up(event: TouchEvent) {
            if (held) {
                event.preventDefault(); // Suppress the synthetic click after a long press.
                if (start && action && hover) {
                    const target = Number(hover.dataset.objectId),
                        source = start.id;
                    latest.current.studio.command(
                        hover.hasAttribute('data-root-drop')
                            ? { type: 'detach', id: source }
                            : action === 'inside'
                              ? {
                                    type: 'attach',
                                    source,
                                    target,
                                    index:
                                        hover.dataset.argumentIndex ===
                                        undefined
                                            ? undefined
                                            : Number(
                                                  hover.dataset.argumentIndex,
                                              ),
                                }
                              : {
                                    type: 'reorder',
                                    source,
                                    target,
                                    after: action === 'after',
                                },
                    );
                    latest.current.setMulti(false);
                }
            }
            held = false;
            reset();
        }

        element.addEventListener('touchstart', down, { passive: true });
        element.addEventListener('touchmove', move, { passive: false });
        element.addEventListener('touchend', up, { passive: false });
        element.addEventListener('touchcancel', reset);
        return () => {
            reset();
            element.removeEventListener('touchstart', down);
            element.removeEventListener('touchmove', move);
            element.removeEventListener('touchend', up);
            element.removeEventListener('touchcancel', reset);
        };
    }, []);
    return panel;
}
