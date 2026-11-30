import type { NextConfig } from 'next';

const config: NextConfig = {
    devIndicators: false,
    allowedDevOrigins: [
        '127.0.0.1',
        'localhost',
        ...(process.env.DEV_ALLOWED_ORIGINS ?? '')
            .split(',')
            .map((host) => host.trim())
            .filter(Boolean),
    ],
};
export default config;
