import styles from './Icon.module.css';

const paths = {
    loft: (
        <>
            <ellipse cx="12" cy="5" rx="6.5" ry="2.5" />
            <path d="M5.5 5c1.5 4 1 8-2 13 0 4 17 4 17 0-3-5-3.5-9-2-13" />
            <path d="M5 14c3 2 11 2 14 0" />
        </>
    ),
    undo: (
        <>
            <path
                d="m8 5-5 5 5 4M4 10h10a6 6 0 0 1 0 12"
                transform="translate(0 -2)"
            />
        </>
    ),
    redo: (
        <>
            <path
                d="m16 5 5 5-5 4m4-4H10a6 6 0 0 0 0 12"
                transform="translate(0 -2)"
            />
        </>
    ),
    export: (
        <>
            <path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4" />
        </>
    ),
    multi: (
        <>
            <rect x="7" y="7" width="12" height="12" rx="2" />
            <path d="M15 4H5a1 1 0 0 0-1 1v10" />
        </>
    ),
    trash: (
        <>
            <path d="M5 6h14M9 6V3h6v3m-9 0 1 14h10l1-14M10 10v6m4-6v6" />
        </>
    ),
    orbit: (
        <>
            <ellipse
                cx="12"
                cy="12"
                rx="10"
                ry="5"
                transform="rotate(-30 12 12)"
            />
            <circle cx="12" cy="12" r="3" />
        </>
    ),
    pan: (
        <>
            <path d="M7 13V7a1.5 1.5 0 0 1 3 0v4-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v7c0 5-3 7-6 7-3 0-5-2-7-5l-3-4q0-3 3-1z" />
        </>
    ),
    plus: (
        <>
            <circle cx="10" cy="10" r="6.5" />
            <path d="m15 15 6 6M7 10h6m-3-3v6" />
        </>
    ),
    minus: (
        <>
            <circle cx="10" cy="10" r="6.5" />
            <path d="m15 15 6 6M7 10h6" />
        </>
    ),
    fit: (
        <>
            <path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5" />
        </>
    ),
    union: (
        <>
            <path d="M13 5a7 7 0 1 0-2 13A7 7 0 1 0 13 5z" />
        </>
    ),
    polygon: (
        <>
            <path d="m12 2 9 6v9l-9 5-9-5V8z" />
        </>
    ),
    ellipse: (
        <>
            <ellipse
                cx="12"
                cy="12"
                rx="9"
                ry="5"
                transform="rotate(-25 12 12)"
            />
        </>
    ),
    triangular: (
        <>
            <path d="m2 12 5-8 10 16 5-8" />
        </>
    ),
    lathe: (
        <>
            <path d="M12 2v20M7 5c6 5-7 10-1 14m11-14c-6 5 7 10 1 14" />
            <ellipse cx="12" cy="18" rx="9" ry="3" />
        </>
    ),
    const: (
        <>
            <path d="M4 12h16" />
        </>
    ),
    sine: (
        <>
            <path d="M2 12c4-14 6-14 10 0s6 14 10 0" />
        </>
    ),
    planar: <path d="M4 4v16h16M5 16l5-8 5 6 5-10" />,
    polar: (
        <>
            <circle cx="12" cy="12" r="8" />
            <path d="m12 12 6-5" />
        </>
    ),
    sum: (
        <>
            <path d="M4 12h16M12 4v16" />
        </>
    ),
    difference: (
        <>
            <path d="M4 12h16" />
        </>
    ),
    newProject: (
        <>
            <path d="M5 3h9l5 5v13H5zM14 3v6h5M9 15h6m-3-3v6" />
        </>
    ),
    openProject: (
        <>
            <path d="M3 17V5h6l2 2h8v3M3 19l3-9h15l-3 9z" />
        </>
    ),
    project: (
        <>
            <path d="M5 3h9l5 5v13H5zM14 3v6h5M12 11v7m-3-3 3 3 3-3" />
        </>
    ),
    solid: (
        <>
            <path
                fill="currentColor"
                stroke="none"
                d="m12 2 9 5-9 5-9-5zm-9 7 8 4.5V23l-8-5zm10 4.5L21 9v9l-8 5z"
            />
        </>
    ),
    wire: (
        <>
            <path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10m0-20v10" />
        </>
    ),
    clone: (
        <>
            <rect x="2" y="3" width="11" height="12" rx="2" />
            <rect x="10" y="10" width="11" height="12" rx="2" />
        </>
    ),
    ruler: (
        <>
            <path d="M6 2h12v20H6zM6 6h6M6 10h4M6 14h6M6 18h4" />
        </>
    ),
    tea: (
        <>
            <path d="M5 9h11v5a5 5 0 0 1-10 0zM16 10h2a3 3 0 0 1 0 6h-3M3 21h16" />
        </>
    ),
    eye: (
        <>
            <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z" />
            <circle cx="12" cy="12" r="2.5" />
        </>
    ),
    off: (
        <>
            <path d="m3 3 18 18M5 7c-2 2-3 5-3 5s4 7 10 7q3 0 5-1M9 5q8-2 13 7l-3 4" />
        </>
    ),
    circle: (
        <>
            <ellipse cx="12" cy="12" rx="9" ry="4.5" />
        </>
    ),
    cube: (
        <>
            <path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10m0-20v10" />
        </>
    ),
    plaster: (
        <>
            <ellipse cx="12" cy="5" rx="6.5" ry="2.5" />
            <path d="M5.5 5c1.5 4 1 8-2 13 0 4 17 4 17 0-3-5-3.5-9-2-13" />
            <path d="M5 14c3 2 11 2 14 0" />
        </>
    ),
    forms: (
        <>
            <path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10m0-20v10" />
        </>
    ),
    part: (
        <>
            <path
                fill="currentColor"
                stroke="none"
                d="m12 2 9 5-9 5-9-5zm-9 7 8 4.5V23l-8-5zm10 4.5L21 9v9l-8 5z"
            />
        </>
    ),
    more: (
        <>
            <circle cx="12" cy="5" r="1.7" fill="currentColor" stroke="none" />
            <circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none" />
            <circle cx="12" cy="19" r="1.7" fill="currentColor" stroke="none" />
        </>
    ),
    back: (
        <>
            <path d="M19 12H5m6-6-6 6 6 6" />
        </>
    ),
};
export type IconName = keyof typeof paths;

export function Icon({ name }: { name: IconName }) {
    return (
        <svg className={styles.icon} aria-hidden="true" viewBox="0 0 24 24">
            {paths[name]}
        </svg>
    );
}
