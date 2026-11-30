'use client';
import { useEffect } from 'react';

export function useMobileLayout() {
    useEffect(() => {
        const mobile = matchMedia('(max-width:720px)');
        const page = document.documentElement;
        let frame = 0;

        function scroll() {
            frame = 0;
            page.style.setProperty(
                '--model-scroll',
                Math.max(0, window.scrollY) + 'px',
            );
        }

        function schedule() {
            if (!frame) frame = requestAnimationFrame(scroll);
        }

        function configure() {
            window.removeEventListener('scroll', schedule);
            cancelAnimationFrame(frame);
            frame = 0;
            if (!mobile.matches) {
                page.style.removeProperty('--model-scroll');
                return;
            }
            scroll();
            window.addEventListener('scroll', schedule, { passive: true });
        }

        mobile.addEventListener('change', configure);
        configure();
        return () => {
            mobile.removeEventListener('change', configure);
            window.removeEventListener('scroll', schedule);
            cancelAnimationFrame(frame);
            page.style.removeProperty('--model-scroll');
        };
    }, []);
}
