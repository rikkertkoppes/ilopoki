import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

function run(command, args, capture = false) {
    return execFileSync(command, args, {
        cwd: root,
        encoding: 'utf8',
        stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    })?.trim();
}

function git(...args) {
    return run('git', args, true);
}

function requireCleanMaster() {
    if (git('branch', '--show-current') !== 'master') {
        throw new Error('Release from master; merge your changes there first.');
    }
    if (git('status', '--porcelain')) {
        throw new Error('Commit or stash all changes before releasing.');
    }
}

function requireFastForward(branch) {
    const ref = `refs/remotes/origin/${branch}`;
    if (!git('for-each-ref', '--format=%(refname)', ref)) return;
    try {
        git('merge-base', '--is-ancestor', ref, 'HEAD');
    } catch {
        throw new Error(`Merge origin/${branch} into master before releasing.`);
    }
}

export function release(args) {
    const [mode = 'patch', ...extra] = args;
    if (extra.length || !['patch', 'minor', 'major', '--push'].includes(mode)) {
        throw new Error('Usage: npm run release -- [patch|minor|major|--push]');
    }
    requireCleanMaster();
    run('git', ['fetch', '--prune', '--tags', 'origin']);
    requireFastForward('master');
    requireFastForward('production');
    run('npm', ['run', 'format:check']);
    run('npm', ['run', 'check']);
    requireCleanMaster();
    if (mode !== '--push') {
        run('npm', [
            'version',
            mode,
            '--git-tag-version=true',
            '--tag-version-prefix=v',
            '--message=chore(release): %s',
        ]);
    }
    requireCleanMaster();
    const { version } = JSON.parse(
        readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
    );
    const lock = JSON.parse(
        readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'),
    );
    if (version !== lock.version || version !== lock.packages[''].version) {
        throw new Error('Package and lockfile versions must match.');
    }
    const tag = `v${version}`;
    if (
        git('rev-parse', `refs/tags/${tag}^{commit}`) !==
        git('rev-parse', 'HEAD')
    ) {
        throw new Error(
            `${tag} must point to HEAD. Do not bump again to retry a push.`,
        );
    }
    try {
        run('git', [
            'push',
            '--atomic',
            'origin',
            'HEAD:refs/heads/master',
            'HEAD:refs/heads/production',
            `refs/tags/${tag}:refs/tags/${tag}`,
        ]);
    } catch {
        throw new Error(
            `Push failed. Keep the release commit and ${tag}; retry with npm run release:push after resolving the remote or access issue.`,
        );
    }
    console.log(`Released ${tag} to origin/master and origin/production.`);
}

if (
    process.argv[1] &&
    pathToFileURL(process.argv[1]).href === import.meta.url
) {
    try {
        release(process.argv.slice(2));
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    }
}
