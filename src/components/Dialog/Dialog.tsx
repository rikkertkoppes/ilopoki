import { type ReactNode, useEffect, useRef } from 'react';

import { Button } from '../Button/Button';

import styles from './Dialog.module.css';

export function Dialog({
    title,
    open,
    onClose,
    children,
    palette = false,
}: {
    title: string;
    open: boolean;
    onClose: () => void;
    children: ReactNode;
    palette?: boolean;
}) {
    const ref = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        const dialog = ref.current;
        if (!dialog) return;
        if (open && !dialog.open) {
            if (palette && matchMedia('(min-width:721px)').matches) {
                dialog.show();
                const rect = document
                    .getElementById('addMore')
                    ?.getBoundingClientRect();
                if (rect) {
                    dialog.style.left =
                        Math.max(
                            8,
                            Math.min(
                                rect.right - dialog.offsetWidth,
                                innerWidth - dialog.offsetWidth - 8,
                            ),
                        ) + 'px';
                    dialog.style.top =
                        Math.max(
                            8,
                            Math.min(
                                rect.bottom + 4,
                                innerHeight - dialog.offsetHeight - 8,
                            ),
                        ) + 'px';
                }
            } else {
                dialog.style.removeProperty('left');
                dialog.style.removeProperty('top');
                dialog.showModal();
            }
        } else if (!open && dialog.open) dialog.close();
    }, [open, palette]);
    useEffect(() => {
        if (!open) return;

        function outside(event: PointerEvent) {
            if (
                palette &&
                ref.current &&
                !ref.current.contains(event.target as Node) &&
                !(
                    event.target instanceof Element &&
                    event.target.closest('#addMore')
                )
            )
                onClose();
        }

        function escape(event: KeyboardEvent) {
            if (event.key === 'Escape') {
                onClose();
                if (palette) document.getElementById('addMore')?.focus();
            }
        }

        document.addEventListener('pointerdown', outside);
        document.addEventListener('keydown', escape);
        return () => {
            document.removeEventListener('pointerdown', outside);
            document.removeEventListener('keydown', escape);
        };
    }, [open, onClose, palette]);
    return (
        <dialog
            ref={ref}
            className={`${styles.dialog} ${palette ? styles.palette : ''}`}
            aria-label={title}
            onCancel={onClose}
            onClick={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <div className={styles.content}>
                <div className={styles.heading}>
                    <strong>{title}</strong>
                    <Button aria-label={`Close ${title}`} onClick={onClose}>
                        ×
                    </Button>
                </div>
                {children}
            </div>
        </dialog>
    );
}
