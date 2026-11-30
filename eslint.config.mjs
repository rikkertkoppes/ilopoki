import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import { defineConfig, globalIgnores } from 'eslint/config';

export default defineConfig([
    ...nextVitals,
    ...nextTs,
    globalIgnores(['.next/**', 'next-env.d.ts', 'coverage/**']),
    {
        files: ['src/components/**/*.{ts,tsx}'],
        rules: {
            'no-restricted-imports': [
                'error',
                {
                    patterns: [
                        {
                            group: [
                                '@/engine',
                                '@/engine/**',
                                '../engine/**',
                                '../../engine/**',
                            ],
                            message:
                                'Components consume hooks; geometry belongs in the engine.',
                        },
                    ],
                },
            ],
        },
    },
    {
        files: ['src/hooks/**/*.{ts,tsx}'],
        rules: {
            'no-restricted-imports': [
                'error',
                {
                    patterns: [
                        {
                            group: ['@/engine/**'],
                            message: 'Hooks use only the public engine facade.',
                        },
                    ],
                },
            ],
        },
    },
    {
        files: ['src/engine/**/*.{ts,js}'],
        rules: {
            'no-restricted-imports': [
                'error',
                {
                    patterns: [
                        {
                            group: [
                                'react',
                                'react/**',
                                'next',
                                'next/**',
                                '@/hooks/**',
                                '@/components/**',
                                '@/rendering/**',
                                '@/services/**',
                            ],
                            message:
                                'The geometry engine must be framework and browser independent.',
                        },
                    ],
                },
            ],
        },
    },
]);
