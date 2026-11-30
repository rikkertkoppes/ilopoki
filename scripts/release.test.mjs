import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { release } from './release.mjs';

vi.mock('node:child_process', () => ({ execFileSync: vi.fn() }));
vi.mock('node:fs', () => ({ readFileSync: vi.fn() }));

function respond(command, args) {
    if (command !== 'git') return '';
    if (args[0] === 'branch') return 'master';
    if (args[0] === 'for-each-ref') return args[2];
    if (args[0] === 'rev-parse') return 'release-sha';
    return '';
}

function commands() {
    return vi
        .mocked(execFileSync)
        .mock.calls.map(([command, args]) => [command, ...args]);
}

beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(execFileSync).mockImplementation(respond);
    vi.mocked(readFileSync).mockReturnValue(
        JSON.stringify({
            version: '0.1.1',
            packages: { '': { version: '0.1.1' } },
        }),
    );
    vi.spyOn(console, 'log').mockImplementation(() => {});
});

describe('release flow', () => {
    it('checks before versioning and pushes both branches and only the release tag atomically', () => {
        release(['minor']);
        const calls = commands();
        const check = calls.findIndex(
            (call) => call.join(' ') === 'npm run check',
        );
        const version = calls.findIndex((call) => call[1] === 'version');
        expect(version).toBeGreaterThan(check);
        expect(calls[version]).toEqual([
            'npm',
            'version',
            'minor',
            '--git-tag-version=true',
            '--tag-version-prefix=v',
            '--message=chore(release): %s',
        ]);
        expect(calls.at(-1)).toEqual([
            'git',
            'push',
            '--atomic',
            'origin',
            'HEAD:refs/heads/master',
            'HEAD:refs/heads/production',
            'refs/tags/v0.1.1:refs/tags/v0.1.1',
        ]);
    });
    it('retries the existing release without another version bump', () => {
        release(['--push']);
        expect(commands().some((call) => call[1] === 'version')).toBe(false);
        expect(commands().at(-1)[1]).toBe('push');
    });
    it.each(['branch', 'status', 'merge-base'])(
        'rejects unsafe repository state at %s before versioning',
        (failure) => {
            vi.mocked(execFileSync).mockImplementation((command, args) => {
                if (command === 'git' && args[0] === failure) {
                    if (failure === 'branch') return 'feature';
                    if (failure === 'status') return ' M package.json';
                    throw new Error('diverged');
                }
                return respond(command, args);
            });
            expect(() => release([])).toThrow();
            expect(
                commands().some((call) =>
                    ['version', 'push'].includes(call[1]),
                ),
            ).toBe(false);
        },
    );
    it('does not version or push when validation fails', () => {
        vi.mocked(execFileSync).mockImplementation((command, args) => {
            if (command === 'npm' && args[1] === 'check')
                throw new Error('failed checks');
            return respond(command, args);
        });
        expect(() => release([])).toThrow('failed checks');
        expect(
            commands().some((call) => ['version', 'push'].includes(call[1])),
        ).toBe(false);
    });
    it('rejects a retry when HEAD no longer matches the release tag', () => {
        vi.mocked(execFileSync).mockImplementation((command, args) =>
            args[1] === 'HEAD' ? 'different-sha' : respond(command, args),
        );
        expect(() => release(['--push'])).toThrow('must point to HEAD');
        expect(commands().some((call) => call[1] === 'push')).toBe(false);
    });
    it('provides a non-bumping recovery command after a rejected push', () => {
        vi.mocked(execFileSync).mockImplementation((command, args) => {
            if (command === 'git' && args[0] === 'push')
                throw new Error('rejected');
            return respond(command, args);
        });
        expect(() => release([])).toThrow('npm run release:push');
    });
});
