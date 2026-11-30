import type { ButtonHTMLAttributes } from 'react';

import styles from './Button.module.css';

export function Button({
    className = '',
    variant = 'plain',
    ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'plain' | 'primary';
}) {
    return (
        <button
            type="button"
            className={`${styles.button} ${styles[variant]} ${className}`}
            {...props}
        />
    );
}
