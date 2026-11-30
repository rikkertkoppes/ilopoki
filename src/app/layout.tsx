import type { Metadata } from 'next';

import './globals.css';

export const metadata: Metadata = {
    title: 'ilo poki · Vase Studio',
    description:
        'Design parametric vessels and slip-casting molds in your browser.',
};

export default function RootLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <html lang="en">
            <body>{children}</body>
        </html>
    );
}
