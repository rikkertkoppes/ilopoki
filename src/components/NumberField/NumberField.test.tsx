// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { NumberField } from './NumberField';

afterEach(cleanup);

describe('numeric editing', () => {
    it('commits typed values on blur and rejects invalid dimensions', () => {
        const change = vi.fn();
        render(
            <NumberField label="Radius" value={30} min={0} onChange={change} />,
        );
        const input = screen.getByRole('spinbutton', { name: 'Radius' });
        fireEvent.change(input, { target: { value: '45.5' } });
        fireEvent.blur(input);
        expect(change).toHaveBeenCalledExactlyOnceWith(45.5);
        fireEvent.change(input, { target: { value: '-2' } });
        fireEvent.blur(input);
        expect(change).toHaveBeenCalledTimes(1);
    });

    it('Escape discards the draft without changing the model', () => {
        const change = vi.fn();
        render(<NumberField label="Radius" value={30} onChange={change} />);
        const input = screen.getByRole('spinbutton');
        fireEvent.focus(input);
        fireEvent.change(input, { target: { value: '99' } });
        fireEvent.keyDown(input, { key: 'Escape' });
        fireEvent.blur(input);
        expect(change).not.toHaveBeenCalled();
        expect((input as HTMLInputElement).value).toBe('30');
    });
});
