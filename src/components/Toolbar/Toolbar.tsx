import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

import type { Studio } from '@/hooks/useStudio';

import { version } from '../../../package.json';
import { Button } from '../Button/Button';
import { Icon } from '../Icon/Icon';

import styles from './Toolbar.module.css';

export function Toolbar({ studio }: { studio: Studio }) {
    const wrapper = useRef<HTMLDivElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const input = useRef<HTMLInputElement>(null);
    const [menu, setMenu] = useState(false);
    useEffect(() => {
        if (!menu) return;
        function outside(event: PointerEvent) {
            if (
                event.target instanceof Node &&
                !wrapper.current?.contains(event.target)
            )
                setMenu(false);
        }
        document.addEventListener('pointerdown', outside);
        return () => document.removeEventListener('pointerdown', outside);
    }, [menu]);

    return (
        <header className={styles.header}>
            <div className={styles.brand}>
                <svg
                    viewBox="0 0 32 36"
                    width="29"
                    height="34"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    aria-hidden="true"
                >
                    <path d="M10 3h12l-2 7c0 5 7 9 7 15 0 3-2 6-4 8H9c-2-2-4-5-4-8 0-6 7-10 7-15z" />
                    <path d="M11 7h10m-10 6h10M8 18h16M6 23h20M6 28h20" />
                </svg>
                <span>ilo poki</span>
            </div>
            <div className={styles.actions}>
                <Button
                    aria-label="Undo"
                    title="Undo (Ctrl/⌘ Z)"
                    disabled={!studio.state.past.length}
                    onClick={studio.undo}
                >
                    <Icon name="undo" />
                </Button>
                <Button
                    aria-label="Redo"
                    title="Redo (Ctrl/⌘ Shift Z)"
                    disabled={!studio.state.future.length}
                    onClick={studio.redo}
                >
                    <Icon name="redo" />
                </Button>
                <div
                    ref={wrapper}
                    className={styles.menuWrap}
                    onBlur={(event) => {
                        if (!event.currentTarget.contains(event.relatedTarget))
                            setMenu(false);
                    }}
                    onKeyDown={(event) => {
                        if (event.key === 'Escape') {
                            setMenu(false);
                            trigger.current?.focus();
                        }
                        if (
                            event.key === 'ArrowDown' ||
                            event.key === 'ArrowUp'
                        ) {
                            event.preventDefault();
                            setMenu(true);
                            const direction =
                                event.key === 'ArrowDown' ? 1 : -1;
                            requestAnimationFrame(() => {
                                const buttons = Array.from(
                                    wrapper.current?.querySelectorAll<
                                        HTMLButtonElement | HTMLAnchorElement
                                    >('#projectMenu button, #projectMenu a') ??
                                        [],
                                );
                                const index = buttons.findIndex(
                                    (button) =>
                                        button === document.activeElement,
                                );
                                buttons[
                                    index < 0
                                        ? direction === 1
                                            ? 0
                                            : buttons.length - 1
                                        : (index + direction + buttons.length) %
                                          buttons.length
                                ]?.focus();
                            });
                        }
                    }}
                >
                    <Button
                        ref={trigger}
                        aria-label="Project actions"
                        aria-expanded={menu}
                        aria-controls="projectMenu"
                        onClick={() => setMenu(!menu)}
                    >
                        <Icon name="more" />
                    </Button>
                    {menu && (
                        <div id="projectMenu" className={styles.menu}>
                            {[
                                'New project',
                                'Open project',
                                'Save project',
                                'Export project',
                            ].map((label) => (
                                <Button
                                    key={label}
                                    onClick={() => {
                                        if (label === 'New project')
                                            studio.newProject();
                                        else if (label === 'Open project')
                                            input.current?.click();
                                        else if (label === 'Save project')
                                            void studio.saveProject();
                                        else void studio.exportProject();
                                        setMenu(false);
                                    }}
                                >
                                    <Icon
                                        name={
                                            label === 'New project'
                                                ? 'newProject'
                                                : label === 'Open project'
                                                  ? 'openProject'
                                                  : label === 'Save project'
                                                    ? 'project'
                                                    : 'export'
                                        }
                                    />
                                    {label}
                                </Button>
                            ))}
                            <hr className={styles.separator} />
                            <Link
                                href="/"
                                className={styles.about}
                                onClick={() => setMenu(false)}
                            >
                                About
                            </Link>
                            <p className={styles.version}>v{version}</p>
                        </div>
                    )}
                </div>
                <input
                    ref={input}
                    hidden
                    type="file"
                    accept=".json,application/json"
                    onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = '';
                        if (file) void studio.openProject(file);
                    }}
                />
            </div>
        </header>
    );
}
