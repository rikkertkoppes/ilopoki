import { type PointerEvent, useRef, useState } from 'react';

import styles from './NumberField.module.css';

interface Props {
    label: string;
    ariaLabel?: string;
    compact?: boolean;
    plain?: boolean;
    value: number;
    onChange: (value: number) => void;
    onEditStart?: () => void;
    onEditEnd?: () => void;
    unit?: string;
    min?: number;
    max?: number;
    step?: number | 'any';
}

export function NumberField({
    label,
    ariaLabel,
    compact = false,
    plain = false,
    value,
    onChange,
    onEditStart,
    onEditEnd,
    unit = '',
    min,
    max,
    step = 'any',
}: Props) {
    const [draft, setDraft] = useState<string | null>(null);
    const cancelled = useRef(false);
    const drag = useRef<{
        id: number;
        x: number;
        y: number;
        value: number;
        next: number;
        axis: 'x' | 'y' | null;
        changed: boolean;
    } | null>(null);

    function commit() {
        if (draft !== null && !cancelled.current) {
            const parsed = Number(draft);
            if (
                draft.trim() &&
                Number.isFinite(parsed) &&
                parsed !== value &&
                (min === undefined || parsed >= min) &&
                (max === undefined || parsed <= max)
            )
                onChange(parsed);
        }
        cancelled.current = false;
        setDraft(null);
    }

    function start(event: PointerEvent<HTMLElement>) {
        if (event.button !== 0 || drag.current) return;
        // A tap focuses the field; dragging does not select text or scroll the page.
        event.preventDefault();
        drag.current = {
            id: event.pointerId,
            x: event.clientX,
            y: event.clientY,
            value,
            next: value,
            axis: null,
            changed: false,
        };
        event.currentTarget.setPointerCapture(event.pointerId);
    }

    function move(event: PointerEvent<HTMLElement>) {
        const current = drag.current;
        if (!current || current.id !== event.pointerId) return;
        const dx = event.clientX - current.x,
            dy = current.y - event.clientY;
        if (!current.axis) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 5) return;
            current.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
        }
        const distance =
            (current.axis === 'x' ? dx : dy) * (event.shiftKey ? 0.1 : 1);
        const fractional = label === 'Phase' || label === 'Bulge';
        const scale = fractional
            ? 0.01 / 3
            : unit === '°'
              ? 0.5
              : label === 'Frequency'
                ? 1 / 12
                : 0.1;
        const precision = fractional || event.shiftKey ? 100 : 1;
        const next = Math.min(
            max ?? Infinity,
            Math.max(
                min ?? -Infinity,
                Math.round((current.value + distance * scale) * precision) /
                    precision,
            ),
        );
        if (next === current.next) return;
        if (!current.changed) onEditStart?.();
        current.changed = true;
        current.next = next;
        setDraft(String(next));
        // A consumer without edit transactions still receives one final value.
        if (onEditStart) onChange(next);
    }

    function finish(event: PointerEvent<HTMLElement>) {
        const current = drag.current;
        if (!current || current.id !== event.pointerId) return;
        drag.current = null;
        if (event.currentTarget.hasPointerCapture(event.pointerId))
            event.currentTarget.releasePointerCapture(event.pointerId);
        if (current.changed) {
            if (!onEditStart) onChange(current.next);
            onEditEnd?.();
            setDraft(null);
        } else if (
            event.type === 'pointerup' &&
            event.currentTarget instanceof HTMLInputElement
        ) {
            event.currentTarget.focus();
            event.currentTarget.select();
        }
    }

    const gestures = {
        onPointerDown: start,
        onPointerMove: move,
        onPointerUp: finish,
        onPointerCancel: finish,
        onLostPointerCapture: finish,
    };
    return (
        <label
            className={`${styles.field} ${compact ? styles.compact : ''} ${plain ? styles.plain : ''}`}
        >
            <span {...gestures} title="Drag to adjust; Shift for precision">
                {label}
            </span>
            <div className={styles.input}>
                <input
                    {...gestures}
                    aria-label={ariaLabel ?? label}
                    type="number"
                    value={draft ?? value}
                    min={min}
                    max={max}
                    step={step}
                    onChange={(event) => setDraft(event.target.value)}
                    onBlur={commit}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter') event.currentTarget.blur();
                        if (event.key === 'Escape') {
                            cancelled.current = true;
                            event.currentTarget.blur();
                        }
                    }}
                />
                <span>{unit}</span>
            </div>
        </label>
    );
}
