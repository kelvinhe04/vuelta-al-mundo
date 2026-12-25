// Publica dist/ en la rama gh-pages sin tocar la rama ni los archivos de trabajo.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const index = join(mkdtempSync(join(tmpdir(), 'vuelta-al-mundo-')), 'index');
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', env: { ...process.env, GIT_INDEX_FILE: index } }).trim();
const quiet = (...args) => { try { return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };

writeFileSync('dist/.nojekyll', '');
git('--work-tree=dist', 'add', '-A', '-f', '.');
const tree = git('write-tree');

quiet('fetch', 'origin', 'gh-pages');
const parent = quiet('rev-parse', '--verify', 'refs/remotes/origin/gh-pages');
const from = quiet('rev-parse', '--short', 'HEAD');
const commit = git('commit-tree', tree, ...(parent ? ['-p', parent] : []), '-m', `Publica ${from}`);
execFileSync('git', ['push', 'origin', `${commit}:refs/heads/gh-pages`], { stdio: 'inherit' });
