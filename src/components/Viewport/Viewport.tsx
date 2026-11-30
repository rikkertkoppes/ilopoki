import type { Studio } from '@/hooks/useStudio';
import { useViewport } from '@/hooks/useViewport';

import { Button } from '../Button/Button';
import { Icon } from '../Icon/Icon';

import styles from './Viewport.module.css';

export function Viewport({ studio }: { studio: Studio }) {
    const { canvas, layer, error, mode, setMode, fit, zoom, axes } =
            useViewport(studio),
        view = studio.state.project.viewport;
    return (
        <section className={styles.viewport} aria-label="3D viewport">
            <canvas
                ref={canvas}
                className={styles.canvas}
                aria-label="Interactive 3D vase viewport"
                tabIndex={0}
            />
            <canvas
                ref={layer}
                className={styles.modelLayer}
                aria-hidden="true"
            />
            <div className={styles.top}>
                <div className={styles.modes}>
                    <Button
                        aria-label="Solid"
                        aria-pressed={!view.wire}
                        onClick={() =>
                            studio.setViewport({ ...view, wire: false })
                        }
                    >
                        <Icon name="solid" />
                    </Button>
                    <Button
                        aria-label="Wireframe"
                        aria-pressed={view.wire}
                        onClick={() =>
                            studio.setViewport({ ...view, wire: true })
                        }
                    >
                        <Icon name="wire" />
                    </Button>
                    <Button
                        className={styles.mobileFit}
                        aria-label="Fit model"
                        onClick={fit}
                    >
                        <Icon name="fit" />
                    </Button>
                </div>
            </div>
            <div className={styles.axis}>
                <svg viewBox="0 0 70 70" aria-label="Coordinate axes">
                    {axes.map(([x, y, label, color]) => (
                        <g key={label}>
                            <path
                                d={`M32 37l${x * 23} ${y * 23}`}
                                stroke={color}
                                strokeWidth="1.7"
                            />
                            <text
                                x={32 + x * 31}
                                y={40 + y * 31}
                                fill={color}
                                fontFamily="monospace"
                                fontSize="10"
                                textAnchor="middle"
                            >
                                {label}
                            </text>
                        </g>
                    ))}
                    <circle cx="32" cy="37" r="2" fill="#788071" />
                </svg>
            </div>
            <div className={styles.nav}>
                <Button
                    aria-label="Orbit"
                    aria-pressed={mode === 'orbit'}
                    onClick={() => setMode('orbit')}
                >
                    <Icon name="orbit" />
                </Button>
                <Button
                    aria-label="Pan (hold Shift while dragging)"
                    aria-pressed={mode === 'pan'}
                    onClick={() => setMode('pan')}
                >
                    <Icon name="pan" />
                </Button>
                <span />
                <Button aria-label="Zoom out" onClick={() => zoom(0.83)}>
                    <Icon name="minus" />
                </Button>
                <Button aria-label="Zoom in" onClick={() => zoom(1.2)}>
                    <Icon name="plus" />
                </Button>
                <span />
                <Button aria-label="Fit model" onClick={fit}>
                    <Icon name="fit" />
                </Button>
            </div>
            {error && (
                <p role="alert" className={styles.error}>
                    {error}
                </p>
            )}
        </section>
    );
}
