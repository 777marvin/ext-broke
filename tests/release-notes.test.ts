/**
 * Release body generator (scripts/release-notes.mjs).
 *
 * The 1.4.2 release went out with an empty body: the workflow used
 * `gh release create --generate-notes`, which only writes "Full Changelog"
 * against the previous git TAG - and that tag was the unpublished v1.4.1.
 * These regressions pin the replacement: the body comes from the tagged tree
 * (docs/releases/<version>.md, else the matching CHANGELOG section), internal
 * sections stay out, relative links become tag-pinned URLs, and the compare
 * range starts at the newest PUBLISHED release.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const SCRIPT = join('scripts', 'release-notes.mjs');

function fixture(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'broke-release-notes-'));
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(root, ...rel.split('/'));
    mkdirSync(join(abs, '..'), { recursive: true });
    writeFileSync(abs, content, 'utf-8');
  }
  return root;
}

function run(args: string[]): { status: number; stdout: string; stderr: string } {
  const res = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf-8' });
  return { status: res.status ?? -1, stdout: res.stdout ?? '', stderr: res.stderr ?? '' };
}

const RELEASE_DOC = [
  '# Broke 9.9.9 - release notes',
  '',
  'Published: **2027-01-01**.',
  '',
  '## Release notes',
  '',
  'Broke 9.9.9 is the fixture release. See [tuning](../tuning.md) and',
  '[the audit notes](../../docs/audit-remediation.md#scope).',
  '',
  '### Highlights',
  '',
  '- **Thing:** works.',
  '',
  '## Verification',
  '',
  'Internal preparation detail that must not reach the release body.',
  '',
].join('\n');

describe('release-notes generator', () => {
  it('uses the release-notes section of the tagged tree and drops internal sections', () => {
    const root = fixture({ 'docs/releases/9.9.9.md': RELEASE_DOC });
    const out = join(root, 'body.md');
    const res = run(['--tag', 'v9.9.9', '--repo', 'o/r', '--root', root, '--out', out]);
    assert.equal(res.status, 0, res.stderr);
    const body = readFileSync(out, 'utf-8');
    assert.match(body, /^Broke 9\.9\.9 is the fixture release\./);
    assert.match(body, /### Highlights/);
    assert.ok(!body.includes('Verification'), 'internal preparation sections stay out of the body');
    assert.ok(!body.includes('Internal preparation detail'));
  });

  it('rewrites relative links to tag-pinned GitHub URLs and keeps anchors', () => {
    const root = fixture({ 'docs/releases/9.9.9.md': RELEASE_DOC });
    const res = run(['--tag', 'v9.9.9', '--repo', 'o/r', '--root', root]);
    assert.equal(res.status, 0, res.stderr);
    assert.match(res.stdout, /\(https:\/\/github\.com\/o\/r\/blob\/v9\.9\.9\/docs\/tuning\.md\)/);
    assert.match(res.stdout, /\(https:\/\/github\.com\/o\/r\/blob\/v9\.9\.9\/docs\/audit-remediation\.md#scope\)/);
  });

  it('falls back to the matching CHANGELOG section when no release doc exists', () => {
    const changelog = [
      '# Changelog',
      '',
      '## [Unreleased]',
      '',
      'future work',
      '',
      '## [9.9.9] - 2027-01-01',
      '',
      'Requires **AiderDesk 0.88 or newer**. See [notes](docs/releases/9.9.9.md).',
      '',
      '### Fixed',
      '',
      '- something fixed.',
      '',
      '## [9.9.8] - 2026-12-31',
      '',
      '- older.',
      '',
    ].join('\n');
    const root = fixture({ 'CHANGELOG.md': changelog });
    const res = run(['--tag', 'v9.9.9', '--repo', 'o/r', '--root', root]);
    assert.equal(res.status, 0, res.stderr);
    assert.match(res.stdout, /Requires \*\*AiderDesk 0\.88 or newer\*\*/);
    assert.match(res.stdout, /\(https:\/\/github\.com\/o\/r\/blob\/v9\.9\.9\/docs\/releases\/9\.9\.9\.md\)/);
    assert.ok(!res.stdout.includes('future work'), 'only the matching version section is used');
    assert.ok(!res.stdout.includes('older.'));
  });

  it('fails loudly instead of publishing an empty body', () => {
    const root = fixture({ 'CHANGELOG.md': '# Changelog\n\n## [1.0.0] - 2026-01-01\n\n- x\n' });
    const res = run(['--tag', 'v9.9.9', '--repo', 'o/r', '--root', root]);
    assert.equal(res.status, 1);
    assert.match(res.stderr, /no release notes for 9\.9\.9/);
  });

  it('links the compare range from the newest PUBLISHED release below the tag', () => {
    const root = fixture({ 'docs/releases/9.9.9.md': RELEASE_DOC });
    const tags = join(root, 'published.txt');
    // v9.9.7 is the newest published release BELOW 9.9.9; v9.9.9 itself is
    // already published on a replay, and v10.0.0 must never win.
    writeFileSync(tags, 'v10.0.0\nv9.9.9\nv9.9.7\nv9.9.5\n', 'utf-8');
    const res = run(['--tag', 'v9.9.9', '--repo', 'o/r', '--root', root, '--published-tags', tags]);
    assert.equal(res.status, 0, res.stderr);
    assert.match(res.stdout, /\*\*Full changelog:\*\* https:\/\/github\.com\/o\/r\/compare\/v9\.9\.7\.\.\.v9\.9\.9/);
  });

  it('omits the compare link when no published release is older', () => {
    const root = fixture({ 'docs/releases/9.9.9.md': RELEASE_DOC });
    const tags = join(root, 'published.txt');
    writeFileSync(tags, 'v9.9.9\n', 'utf-8');
    const res = run(['--tag', 'v9.9.9', '--repo', 'o/r', '--root', root, '--published-tags', tags]);
    assert.equal(res.status, 0, res.stderr);
    assert.ok(!res.stdout.includes('Full changelog'));
  });

  it('rejects a malformed tag, repo or published-tags path without crashing', () => {
    const root = fixture({ 'docs/releases/9.9.9.md': RELEASE_DOC });
    assert.equal(run(['--tag', '9.9.9', '--repo', 'o/r', '--root', root]).status, 1);
    assert.equal(run(['--tag', 'v9.9.9', '--repo', 'nope', '--root', root]).status, 1);
    const missingTags = run(['--tag', 'v9.9.9', '--repo', 'o/r', '--root', root, '--published-tags', join(root, 'gone.txt')]);
    assert.equal(missingTags.status, 0, 'a missing published list only drops the compare link');
    assert.match(missingTags.stderr, /not found/);
  });

  it('regression: the repository tree yields the 1.4.2 release body, not gh generate-notes', () => {
    const tags = join(mkdtempSync(join(tmpdir(), 'broke-release-tags-')), 'published.txt');
    writeFileSync(tags, 'v1.4.2\nv1.4.0\nv1.3.3\n', 'utf-8');
    const res = run(['--tag', 'v1.4.2', '--repo', '777marvin/ext-broke', '--published-tags', tags]);
    assert.equal(res.status, 0, res.stderr);
    assert.match(res.stdout, /^Broke 1\.4\.2 is the measurability and multi-agent release\./);
    assert.ok(!res.stdout.includes('Preparation evidence'), 'internal sections stay out');
    assert.match(res.stdout, /compare\/v1\.4\.0\.\.\.v1\.4\.2/, 'v1.4.1 was never published and must not bound the compare range');
    assert.ok(!res.stdout.includes('compare/v1.4.1'));
  });
});
