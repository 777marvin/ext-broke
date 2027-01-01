/**
 * Tests for the self-update flow (/broke update). All I/O is injected
 * (UpdateDeps), so these run hermetically: no GitHub access, no system tar,
 * no npm - only real filesystem operations against temp directories.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import {
  closeSync,
  cpSync,
  ftruncateSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  existsSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import {
  compareSemver,
  mapUpdateFailure,
  MAX_PRESERVED_ERRORS_BYTES,
  MAX_PRESERVED_INDEX_BYTES,
  MAX_PRESERVED_SNAPSHOT_BYTES,
  normalizeTag,
  recoverStaleBackup,
  releaseAssetName,
  replaceInstallationInPlace,
  resolveLatestVersion,
  runUpdate,
  SIG_ASSET_NAME,
  streamResponseToFileWithCap,
  SUMS_ASSET_NAME,
  swapInstallDirectory,
} from '../update';

let tmp: string;
before(() => {
  tmp = mkdtempSync(join(tmpdir(), 'broke-update-'));
});
after(() => {
  rmSync(tmp, { recursive: true, force: true });
});

/** Build a fake installed extension directory. */
function fakeInstall(version: string): string {
  const dir = join(tmp, `install-${version}-${Math.random().toString(36).slice(2)}`);
  mkdirSync(dir);
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'broke', version }));
  writeFileSync(join(dir, 'package-lock.json'), JSON.stringify({ version }));
  writeFileSync(join(dir, 'index.ts'), `// v${version}`);
  writeFileSync(join(dir, 'config.json'), '{"level":"truncate"}');
  writeFileSync(join(dir, 'stats.jsonl'), '{"taskId":"t"}\n');
  writeFileSync(join(dir, 'stats.jsonl.1'), '{"taskId":"older"}\n');
  writeFileSync(join(dir, 'measure.jsonl'), '{"runs":1}\n');
  mkdirSync(join(dir, 'errors'));
  writeFileSync(join(dir, 'errors', 'out.txt'), 'full tool output');
  mkdirSync(join(dir, 'snapshots'));
  writeFileSync(join(dir, 'snapshots', 't1.json'), '{"goal":"g"}');
  mkdirSync(join(dir, 'node_modules'));
  writeFileSync(join(dir, 'node_modules', 'dep.js'), '// old dep');
  return dir;
}

interface FakeCalls {
  downloads: string[];
  npmCiDirs: string[];
}

/**
 * Fake UpdateDeps whose "tarball" extracts into one GitHub-style root
 * folder (`ext-broke-<version>/`) containing payloadFiles. The release JSON
 * carries a full signed-asset set; verification is stubbed per test.
 */
function makeDeps(
  releaseTag: string | Error,
  payloadVersion: string,
  payloadFiles: Record<string, string>,
  opts: { failExtract?: Error; failNpm?: Error; failVerify?: Error; calls?: FakeCalls } = {},
) {
  const artifact = releaseAssetName(releaseTag as string);
  return {
    fetchJson: async (url: string) => {
      if (!url.includes('/releases/latest') && !url.includes('/releases/tags/')) throw new Error(`unexpected url ${url}`);
      if (releaseTag instanceof Error) throw releaseTag;
      // Explicit-tag installs resolve /releases/tags/<tag> - unknown tags 404.
      if (url.includes('/releases/tags/') && !url.endsWith(`/${String(releaseTag)}`)) {
        throw new Error('HTTP 404 - Not Found');
      }
      return {
        tag_name: releaseTag,
        assets: [
          { name: artifact, browser_download_url: `https://assets.test/${artifact}` },
          { name: SUMS_ASSET_NAME, browser_download_url: 'https://assets.test/SHA256SUMS' },
          { name: SIG_ASSET_NAME, browser_download_url: 'https://assets.test/SHA256SUMS.sig' },
        ],
      };
    },
    downloadTarball: async (_url: string, destFile: string) => {
      opts.calls?.downloads.push(_url);
      writeFileSync(destFile, 'tarball-bytes');
    },
    downloadBytes: async () => new Uint8Array([1, 2, 3]),
    verifyRelease: () => {
      if (opts.failVerify) throw opts.failVerify;
    },
    extractTarball: async (_archive: string, destDir: string) => {
      if (opts.failExtract) throw opts.failExtract;
      const root = join(destDir, `ext-broke-${payloadVersion}`);
      for (const [name, content] of Object.entries(payloadFiles)) {
        const p = join(root, name);
        mkdirSync(dirname(p), { recursive: true });
        writeFileSync(p, content);
      }
    },
    runNpmCi: async (dir: string) => {
      opts.calls?.npmCiDirs.push(dir);
      if (opts.failNpm) throw opts.failNpm;
      // Simulate what npm ci would produce in the staged payload.
      mkdirSync(join(dir, 'node_modules'), { recursive: true });
      writeFileSync(join(dir, 'node_modules', 'fresh.js'), '// fresh dep');
    },
  };
}

function payloadV(target: string): Record<string, string> {
  return {
    'package.json': JSON.stringify({ name: 'broke', version: target }),
    'package-lock.json': JSON.stringify({ version: target, changed: true }),
    'index.ts': `// v${target} new code`,
    'README.md': 'readme',
  };
}

const V06_PAYLOAD = payloadV('0.6.0');

describe('normalizeTag', () => {
  it('accepts canonical and bare versions, rejects everything else', () => {
    assert.equal(normalizeTag('v0.6.0'), 'v0.6.0');
    assert.equal(normalizeTag('0.6.0'), 'v0.6.0');
    assert.equal(normalizeTag(' 1.2.3 '), 'v1.2.3');
    assert.equal(normalizeTag('main'), null);
    assert.equal(normalizeTag('v1.2'), null);
    assert.equal(normalizeTag('v1.2.3-rc1'), null); // pre-release tags are out of scope
    assert.equal(normalizeTag('../../etc'), null); // never reach a URL
    assert.equal(normalizeTag(''), null);
  });
});

describe('compareSemver', () => {
  it('orders numerically, not lexicographically', () => {
    assert.ok(compareSemver('0.10.0', '0.9.0') > 0);
    assert.ok(compareSemver('1.0.0', '0.99.99') > 0);
    assert.ok(compareSemver('0.5.1', '0.5.1') === 0);
    assert.ok(compareSemver('0.5.1', '0.5.2') < 0);
  });
});

describe('resolveLatestVersion', () => {
  it('prefers /releases/latest', async () => {
    const urls: string[] = [];
    const res = await resolveLatestVersion(async (url) => {
      urls.push(url);
      return { tag_name: 'v0.6.0' };
    });
    assert.deepEqual(res, { tag: 'v0.6.0', version: '0.6.0' });
    assert.match(urls[0], /\/releases\/latest$/);
  });

  it('falls back to the highest-semver tag when there is no release', async () => {
    const res = await resolveLatestVersion(async (url) => {
      if (url.includes('/releases/latest')) throw new Error('HTTP 404');
      return [
        { name: 'v0.4.0' },
        { name: 'not-a-tag' },
        { name: 'v0.10.0' },
        { name: 'v0.9.0' },
      ];
    });
    assert.deepEqual(res, { tag: 'v0.10.0', version: '0.10.0' });
  });

  it('fails with a reason when nothing valid is found', async () => {
    await assert.rejects(
      resolveLatestVersion(async () => {
        throw new Error('HTTP 403 rate limited');
      }),
      /rate limited/,
    );
  });
});

describe('runUpdate (install)', () => {
  it('updates in place, preserves runtime state and refreshes deps on lockfile change', async () => {
    const install = fakeInstall('0.5.1');
    const calls: FakeCalls = { downloads: [], npmCiDirs: [] };
    const hookLog: string[] = [];
    const res = await runUpdate(
      { mode: 'install' },
      {
        onBeforeSwap: () => hookLog.push('before'),
        onAfterSwap: () => hookLog.push('after'),
      },
      makeDeps('v0.6.0', '0.6.0', V06_PAYLOAD, { calls }),
      install,
    );

    assert.ok(res.ok, res.message);
    assert.equal(res.updated, true);
    assert.equal(res.currentVersion, '0.5.1');
    assert.equal(res.targetVersion, '0.6.0');
    assert.match(res.message, /updated: v0\.5\.1 → v0\.6\.0/);
    assert.match(res.message, /Restart AiderDesk/);
    assert.deepEqual(hookLog, ['before', 'after']);

    // New code is installed.
    assert.equal(JSON.parse(readFileSync(join(install, 'package.json'), 'utf-8')).version, '0.6.0');
    assert.match(readFileSync(join(install, 'index.ts'), 'utf-8'), /new code/);
    assert.equal(readFileSync(join(install, '.deployed-version'), 'utf-8').trim(), 'v0.6.0');
    // Runtime state survived.
    assert.equal(readFileSync(join(install, 'config.json'), 'utf-8'), '{"level":"truncate"}');
    assert.equal(existsSync(join(install, 'stats.jsonl')), true);
    assert.equal(existsSync(join(install, 'stats.jsonl.1')), true);
    assert.equal(existsSync(join(install, 'measure.jsonl')), true);
    assert.equal(readFileSync(join(install, 'errors', 'out.txt'), 'utf-8'), 'full tool output');
      assert.equal(readFileSync(join(install, 'snapshots', 't1.json'), 'utf-8'), '{"goal":"g"}');
    // Dependencies were refreshed inside the staged payload (lockfile changed).
    assert.equal(calls.npmCiDirs.length, 1);
    assert.equal(existsSync(join(install, 'node_modules', 'fresh.js')), true);
    // The artifact is downloaded from the release ASSET (signed pipeline),
    // not from GitHub's auto-generated archive.
    assert.equal(calls.downloads[0], 'https://assets.test/broke-v0.6.0.tar.gz');
    // No leftovers.
    assert.equal(existsSync(`${install}.old`), false);
  });

  it('is a no-op when already on the latest release', async () => {
    const install = fakeInstall('0.6.0');
    const calls: FakeCalls = { downloads: [], npmCiDirs: [] };
    const res = await runUpdate({ mode: 'install' }, {}, makeDeps('v0.6.0', '0.6.0', V06_PAYLOAD, { calls }), install);
    assert.ok(res.ok, res.message);
    assert.equal(res.updated, false);
    assert.match(res.message, /already on v0\.6\.0/);
    assert.equal(calls.downloads.length, 0);
    assert.match(readFileSync(join(install, 'index.ts'), 'utf-8'), /^\/\/ v0\.6\.0$/); // old file untouched
  });

  it('refuses a release WITHOUT signed artifacts (strict trust model, R1)', async () => {
    const install = fakeInstall('0.5.1');
    const deps = makeDeps('v0.6.0', '0.6.0', V06_PAYLOAD);
    // Strip the asset set: an old-style unsigned release object.
    const originalFetch = deps.fetchJson;
    type ReleaseJson = Awaited<ReturnType<typeof originalFetch>>;
    deps.fetchJson = async (url: string): Promise<ReleaseJson> => {
      const rel = (await originalFetch(url)) as Record<string, unknown>;
      return { tag_name: rel.tag_name } as unknown as ReleaseJson;
    };
    const res = await runUpdate({ mode: 'install' }, {}, deps, install);
    assert.equal(res.ok, false);
    assert.match(res.message, /no signed artifacts/);
    assert.match(readFileSync(join(install, 'index.ts'), 'utf-8'), /^\/\/ v0\.5\.1$/); // untouched
    assert.equal(existsSync(join(install, '.deployed-version')), false);
  });

  it('refuses when signature verification fails - nothing is extracted or installed', async () => {
    const install = fakeInstall('0.5.1');
    const calls: FakeCalls = { downloads: [], npmCiDirs: [] };
    const res = await runUpdate(
      { mode: 'install' },
      {},
      makeDeps('v0.6.0', '0.6.0', V06_PAYLOAD, {
        calls,
        failVerify: new Error('boom - bad signature'),
      }),
      install,
    );
    assert.equal(res.ok, false);
    assert.match(res.message, /boom - bad signature/);
    assert.equal(existsSync(join(install, 'node_modules', 'fresh.js')), false, 'npm ci must not have run');
    assert.match(readFileSync(join(install, 'index.ts'), 'utf-8'), /^\/\/ v0\.5\.1$/); // untouched
    assert.equal(existsSync(`${install}.old`), false, 'no backup may linger after a refused update');
  });

  it('installs an explicitly requested older tag as a downgrade', async () => {
    const install = fakeInstall('0.6.0');
    const res = await runUpdate(
      { mode: 'install', tag: 'v0.5.1' },
      {},
      makeDeps('v0.5.1', '0.5.1', payloadV('0.5.1')),
      install,
    );
    assert.ok(res.ok, res.message);
    assert.equal(res.updated, true);
    assert.match(res.message, /downgraded: v0\.6\.0 → v0\.5\.1/);
    assert.equal(JSON.parse(readFileSync(join(install, 'package.json'), 'utf-8')).version, '0.5.1');
  });

  it('reinstalls the same explicit version (repair path)', async () => {
    const install = fakeInstall('0.6.0');
    const res = await runUpdate({ mode: 'install', tag: '0.6.0' }, {}, makeDeps('v0.6.0', '0.6.0', V06_PAYLOAD), install);
    assert.ok(res.ok, res.message);
    assert.equal(res.updated, true);
    assert.match(res.message, /reinstalled: v0\.6\.0 → v0\.6\.0/);
  });

  it('refuses an invalid explicit tag before any network call', async () => {
    const install = fakeInstall('0.5.1');
    const res = await runUpdate({ mode: 'install', tag: '../../evil' }, {}, makeDeps(new Error('must not be called'), '0.0.0', {}), install);
    assert.equal(res.ok, false);
    assert.match(res.message, /invalid version/);
  });

  it('refuses to run inside a git checkout', async () => {
    const install = fakeInstall('0.5.1');
    mkdirSync(join(install, '.git'));
    const res = await runUpdate({ mode: 'install' }, {}, makeDeps(new Error('must not be called'), '0.0.0', {}), install);
    assert.equal(res.ok, false);
    assert.match(res.message, /git checkout/);
    assert.match(res.message, /deploy\.ps1/);
  });

  it('leaves the installation unchanged when extraction fails', async () => {
    const install = fakeInstall('0.5.1');
    const res = await runUpdate(
      { mode: 'install' },
      {},
      makeDeps('v0.6.0', '0.6.0', V06_PAYLOAD, { failExtract: new Error('corrupt archive') }),
      install,
    );
    assert.equal(res.ok, false);
    assert.match(res.message, /unchanged/);
    assert.equal(JSON.parse(readFileSync(join(install, 'package.json'), 'utf-8')).version, '0.5.1');
    assert.equal(existsSync(`${install}.old`), false);
    assert.equal(existsSync(join(install, 'errors', 'out.txt')), true);
  });

  it('aborts without swapping when the dependency refresh fails', async () => {
    const install = fakeInstall('0.5.1');
    const res = await runUpdate(
      { mode: 'install' },
      {},
      makeDeps('v0.6.0', '0.6.0', V06_PAYLOAD, { failNpm: new Error('npm ci exploded') }),
      install,
    );
    assert.equal(res.ok, false);
    assert.match(res.message, /npm ci exploded/);
    assert.match(res.message, /unchanged/);
    assert.equal(JSON.parse(readFileSync(join(install, 'package.json'), 'utf-8')).version, '0.5.1');
    assert.equal(existsSync(`${install}.old`), false);
  });

  it('serializes concurrent updates with a busy message', async () => {
    const install = fakeInstall('0.5.1');
    let releaseDownload!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseDownload = resolve;
    });
    const slow = makeDeps('v0.7.0', '0.7.0', payloadV('0.7.0'));
    slow.downloadTarball = async (_url, destFile) => {
      await gate;
      writeFileSync(destFile, 'x');
    };

    const first = runUpdate({ mode: 'install' }, {}, slow, install);
    const second = await runUpdate({ mode: 'install' }, {}, makeDeps('v0.7.0', '0.7.0', payloadV('0.7.0')), install);
    assert.equal(second.ok, false);
    assert.match(second.message, /already running/);

    releaseDownload();
    const done = await first;
    assert.ok(done.ok, done.message);
    assert.equal(JSON.parse(readFileSync(join(install, 'package.json'), 'utf-8')).version, '0.7.0');
  });
});

describe('runUpdate (check)', () => {
  it('reports an available newer release without touching anything', async () => {
    const install = fakeInstall('0.5.1');
    const res = await runUpdate({ mode: 'check' }, {}, makeDeps('v0.6.0', '0.6.0', V06_PAYLOAD), install);
    assert.ok(res.ok, res.message);
    assert.equal(res.updated, false);
    assert.match(res.message, /v0\.6\.0 is available \(installed: v0\.5\.1\)/);
    assert.equal(JSON.parse(readFileSync(join(install, 'package.json'), 'utf-8')).version, '0.5.1');
  });

  it('reports up-to-date', async () => {
    const install = fakeInstall('0.6.0');
    const res = await runUpdate({ mode: 'check' }, {}, makeDeps('v0.6.0', '0.6.0', V06_PAYLOAD), install);
    assert.ok(res.ok, res.message);
    assert.match(res.message, /already on v0\.6\.0/);
  });
});

describe('swapInstallDirectory / replaceInstallationInPlace', () => {
  it('swaps atomically: new content in, backup gone', () => {
    const install = join(tmp, `swap-${Math.random().toString(36).slice(2)}`);
    mkdirSync(install);
    writeFileSync(join(install, 'old.txt'), 'old');
    const payload = join(tmp, `payload-${Math.random().toString(36).slice(2)}`);
    mkdirSync(payload);
    writeFileSync(join(payload, 'new.txt'), 'new');

    assert.equal(swapInstallDirectory(install, payload, 'v9.9.9'), 'swapped');
    assert.equal(readFileSync(join(install, 'new.txt'), 'utf-8'), 'new');
    assert.equal(existsSync(join(install, 'old.txt')), false);
    assert.equal(existsSync(`${install}.old`), false);
    assert.equal(readFileSync(join(install, '.deployed-version'), 'utf-8').trim(), 'v9.9.9');
  });

  it('recovers a stale backup left by an interrupted swap', () => {
    const install = join(tmp, `stale-${Math.random().toString(36).slice(2)}`);
    mkdirSync(install);
    writeFileSync(join(install, 'current.txt'), 'current');
    const backup = `${install}.old`;
    mkdirSync(backup);
    writeFileSync(join(backup, 'ancient.txt'), 'ancient');
    const payload = join(tmp, `stale-payload-${Math.random().toString(36).slice(2)}`);
    mkdirSync(payload);
    writeFileSync(join(payload, 'new.txt'), 'new');

    assert.equal(swapInstallDirectory(install, payload, 'v1.0.0'), 'swapped'); // stale backup dropped
    assert.equal(existsSync(backup), false);
    assert.equal(readFileSync(join(install, 'new.txt'), 'utf-8'), 'new');
  });

  it('in-place fallback fully replaces content and removes the backup', () => {
    const install = join(tmp, `inplace-${Math.random().toString(36).slice(2)}`);
    mkdirSync(install);
    writeFileSync(join(install, 'only-old.txt'), 'legacy');
    writeFileSync(join(install, 'shared.txt'), 'old shared');
    const payload = join(tmp, `inplace-payload-${Math.random().toString(36).slice(2)}`);
    mkdirSync(payload);
    writeFileSync(join(payload, 'shared.txt'), 'new shared');

    replaceInstallationInPlace(install, payload, 'v8.8.8');
    assert.equal(readFileSync(join(install, 'shared.txt'), 'utf-8'), 'new shared');
    assert.equal(existsSync(join(install, 'only-old.txt')), false); // full replacement
    assert.equal(existsSync(`${install}.old`), false);
    assert.equal(readFileSync(join(install, '.deployed-version'), 'utf-8').trim(), 'v8.8.8');
  });

  it('rolls back completely when staging hits an unmovable payload entry it cannot snapshot', () => {
    const install = join(tmp, `lockmove-${Math.random().toString(36).slice(2)}`);
    mkdirSync(install);
    for (const name of ['a-old.txt', 'b-old.txt', 'c-old.txt']) {
      writeFileSync(join(install, name), 'old');
    }
    const payload = join(tmp, `lockmove-payload-${Math.random().toString(36).slice(2)}`);
    mkdirSync(payload);
    writeFileSync(join(payload, 'new.txt'), 'new');
    writeFileSync(join(payload, 'b-old.txt'), 'new b'); // payload covers it -> merge path

    // The historical corruption: entry #2 cannot be renamed (transient lock)
    // and the old code aborted mid-loop, stranding the leading entries in the
    // backup. The hardened version must put everything back. The payload DOES
    // carry b-old.txt, so the rename failure falls back to a snapshot copy -
    // and that copy failing too is the hard, fail-closed case.
    let calls = 0;
    assert.throws(
      () =>
        replaceInstallationInPlace(install, payload, 'v7.7.7', {
          rename: (from, to) => {
            calls += 1;
            if (calls === 2) throw new Error('EPERM: locked by another process');
            renameSync(from, to);
          },
          copyRaw: (from, to) => {
            if (basename(from) === 'b-old.txt' && from.startsWith(install)) throw new Error('EPERM: still locked');
            cpSync(from, to, { recursive: true });
          },
        }),
        /cannot stage 'b-old\.txt'.*cannot snapshot it either.*previous installation is intact/s,
    );
    for (const name of ['a-old.txt', 'b-old.txt', 'c-old.txt']) {
      assert.equal(readFileSync(join(install, name), 'utf-8'), 'old', name);
    }
    assert.equal(existsSync(join(install, 'new.txt')), false); // nothing copied
    assert.equal(existsSync(`${install}.old`), false); // backup fully folded back
  });

  it('leaves a pinned entry the payload does not carry in place instead of failing the update', () => {
    const install = join(tmp, `pinned-${Math.random().toString(36).slice(2)}`);
    mkdirSync(install);
    writeFileSync(join(install, 'a-old.txt'), 'old');
    mkdirSync(join(install, 'coverage'));
    writeFileSync(join(install, 'coverage', 'report.json'), '{}');
    const payload = join(tmp, `pinned-payload-${Math.random().toString(36).slice(2)}`);
    mkdirSync(payload);
    writeFileSync(join(payload, 'new.txt'), 'new');

    // v1.4.2 on Windows: a coverage/ folder the OS kept pinned aborted the
    // whole in-place swap, so `/broke update` failed until it was deleted by
    // hand. A pinned extra the payload does not ship is now left in place and
    // reported - the payload is still applied completely.
    const leftovers = replaceInstallationInPlace(install, payload, 'v7.7.7', {
      rename: (from, to) => {
        if (basename(from) === 'coverage') throw new Error('EPERM: pinned by another handle');
        renameSync(from, to);
      },
    });

    assert.deepEqual(leftovers, ['coverage']);
    assert.equal(existsSync(join(install, 'a-old.txt')), false, 'entries the payload drops are still removed');
    assert.equal(existsSync(join(install, 'new.txt')), true);
    assert.equal(readFileSync(join(install, 'coverage', 'report.json'), 'utf-8'), '{}');
    assert.equal(readFileSync(join(install, '.deployed-version'), 'utf-8').trim(), 'v7.7.7');
    assert.equal(existsSync(`${install}.old`), false);
  });

  it('detects an incomplete in-place copy and restores the previous installation', () => {
    const install = join(tmp, `partial-${Math.random().toString(36).slice(2)}`);
    mkdirSync(install);
    writeFileSync(join(install, 'keep.txt'), 'keep');
    const payload = join(tmp, `partial-payload-${Math.random().toString(36).slice(2)}`);
    mkdirSync(payload);
    writeFileSync(join(payload, 'new.txt'), 'new');

    // Simulate a copier dying part-way: some files land, one goes missing.
    assert.throws(
      () =>
        replaceInstallationInPlace(install, payload, 'v6.6.6', {
          copyRaw: (from, to) => {
            cpSync(from, to, { recursive: true });
            rmSync(join(to, 'new.txt'), { force: true });
          },
        }),
        /payload copy incomplete/,
    );
    assert.equal(readFileSync(join(install, 'keep.txt'), 'utf-8'), 'keep'); // restored
    assert.equal(existsSync(join(install, 'new.txt')), false); // partial copy wiped
    assert.equal(existsSync(`${install}.old`), false);
  });

  it('verifies the rename-swap copy and restores the backup on mismatch', () => {
    const install = join(tmp, `swapverify-${Math.random().toString(36).slice(2)}`);
    mkdirSync(install);
    writeFileSync(join(install, 'old.txt'), 'old');
    const payload = join(tmp, `swapverify-payload-${Math.random().toString(36).slice(2)}`);
    mkdirSync(payload);
    writeFileSync(join(payload, 'new.txt'), 'new');

    assert.throws(
      () =>
        swapInstallDirectory(install, payload, 'v5.5.5', {
          copyRaw: (from, to) => {
            cpSync(from, to, { recursive: true });
            rmSync(join(to, 'new.txt'), { force: true });
          },
        }),
        /payload copy incomplete/,
    );
    assert.equal(readFileSync(join(install, 'old.txt'), 'utf-8'), 'old'); // backup moved back
    assert.equal(existsSync(join(install, 'new.txt')), false);
    assert.equal(existsSync(`${install}.old`), false);
  });

  it('merges over an unmovable directory instead of failing (payload covers it)', () => {
    const install = join(tmp, `mergedir-${Math.random().toString(36).slice(2)}`);
    mkdirSync(install);
    mkdirSync(join(install, 'docs'));
    writeFileSync(join(install, 'docs', 'shared.md'), 'old shared');
    writeFileSync(join(install, 'docs', 'stale-only.txt'), 'stale');
    writeFileSync(join(install, 'index.ts'), '// old');
    const payload = join(tmp, `mergedir-payload-${Math.random().toString(36).slice(2)}`);
    mkdirSync(payload);
    mkdirSync(join(payload, 'docs'));
    writeFileSync(join(payload, 'docs', 'shared.md'), 'new shared');
    writeFileSync(join(payload, 'index.ts'), '// new');

    replaceInstallationInPlace(install, payload, 'v7.7.7', {
      rename: (from, to) => {
        if (from.endsWith('docs')) throw new Error('EPERM: operation not permitted, rename');
        renameSync(from, to);
      },
    });

    assert.equal(readFileSync(join(install, 'docs', 'shared.md'), 'utf-8'), 'new shared'); // merged
    assert.equal(existsSync(join(install, 'docs', 'stale-only.txt')), false); // pruned
    assert.equal(readFileSync(join(install, 'index.ts'), 'utf-8'), '// new'); // swapped
    assert.equal(readFileSync(join(install, '.deployed-version'), 'utf-8').trim(), 'v7.7.7');
    assert.equal(existsSync(`${install}.old`), false);
  });

  it('overwrites an unmovable file when the payload covers it', () => {
    const install = join(tmp, `mergefile-${Math.random().toString(36).slice(2)}`);
    mkdirSync(install);
    writeFileSync(join(install, 'locked.ts'), '// old code');
    const payload = join(tmp, `mergefile-payload-${Math.random().toString(36).slice(2)}`);
    mkdirSync(payload);
    writeFileSync(join(payload, 'locked.ts'), '// new code');

    replaceInstallationInPlace(install, payload, 'v6.6.6', {
      rename: (from, to) => {
        if (from.endsWith('locked.ts')) throw new Error('EPERM: operation not permitted, rename');
        renameSync(from, to);
      },
    });

    assert.equal(readFileSync(join(install, 'locked.ts'), 'utf-8'), '// new code');
    assert.equal(existsSync(`${install}.old`), false);
  });

  it('restores merged entries from their snapshot when the copy fails', () => {
    const install = join(tmp, `mergerollback-${Math.random().toString(36).slice(2)}`);
    mkdirSync(install);
    mkdirSync(join(install, 'docs'));
    writeFileSync(join(install, 'docs', 'old.md'), 'keep me');
    writeFileSync(join(install, 'other.txt'), 'old other');
    const payload = join(tmp, `mergerollback-payload-${Math.random().toString(36).slice(2)}`);
    mkdirSync(payload);
    mkdirSync(join(payload, 'docs'));
    writeFileSync(join(payload, 'docs', 'old.md'), 'new md');
    writeFileSync(join(payload, 'other.txt'), 'new other');

    let copyCalls = 0;
    assert.throws(
      () =>
        replaceInstallationInPlace(install, payload, 'v5.5.5', {
          rename: (from, to) => {
            if (from.endsWith('docs')) throw new Error('EPERM: locked by host view');
            renameSync(from, to);
          },
          copyRaw: (from, to) => {
            copyCalls += 1;
            if (copyCalls === 1) throw new Error('copy died part-way');
            cpSync(from, to, { recursive: true });
          },
        }),
      /copy died/,
    );

    // Complete rollback: staged entry renamed back, merged entry rebuilt from
    // its backup snapshot.
    assert.equal(readFileSync(join(install, 'other.txt'), 'utf-8'), 'old other');
    assert.equal(readFileSync(join(install, 'docs', 'old.md'), 'utf-8'), 'keep me');
    assert.equal(existsSync(`${install}.old`), false);
  });
});

describe('errors/ archive preserve cap', () => {
  it('carries a small archive over without warnings', async () => {
    const install = fakeInstall('0.5.1');
    const res = await runUpdate({ mode: 'install' }, {}, makeDeps('v0.6.0', '0.6.0', V06_PAYLOAD), install);
    assert.ok(res.ok, res.message);
    assert.deepEqual(res.warnings ?? [], []);
    assert.equal(readFileSync(join(install, 'errors', 'out.txt'), 'utf-8'), 'full tool output');
  });

  it('preserves an oversized archive in a recovery directory instead of losing it (BRK-004)', async () => {
    const install = fakeInstall('0.5.1');
    // Sparse file: create empty, then extend to a huge LOGICAL size (what
    // statSync/dirSizeBytes report) without writing the bytes - instant.
    const fh = openSync(join(install, 'errors', 'huge.bin'), 'w');
    ftruncateSync(fh, MAX_PRESERVED_ERRORS_BYTES + 1);
    closeSync(fh);
    const res = await runUpdate({ mode: 'install' }, {}, makeDeps('v0.6.0', '0.6.0', V06_PAYLOAD), install);
    assert.ok(res.ok, res.message);
    assert.equal(res.warnings?.length, 1);
    assert.match(res.warnings?.[0] ?? '', /100 MB/);
    // BRK-004: "not carried over" must mean "preserved outside the swap
    // path", never "destroyed with the backup after a successful swap".
    const recoveryName = /update-recovery[^\s'"]*/.exec(res.warnings?.[0] ?? '')?.[0] ?? '';
    assert.ok(recoveryName, 'the warning must point at the recovery directory');
    const recovery = join(dirname(install), recoveryName);
    assert.equal(existsSync(join(recovery, 'errors', 'huge.bin')), true, 'the oversized archive must survive the update');
    assert.equal(existsSync(join(recovery, 'errors', 'out.txt')), true, 'the whole errors/ tree is preserved, not just the big file');
    const manifest = JSON.parse(readFileSync(join(recovery, 'RECOVERY-README.json'), 'utf-8')) as { entries: string[] };
    assert.ok(manifest.entries.includes('errors'), 'the manifest records what was recovered');
    assert.equal(existsSync(join(install, 'errors', 'out.txt')), false); // not carried into the new install
    assert.match(res.message, /updated: v0\.5\.1/);
  });
});

describe('index/ preserve cap (F4, plan decision E2)', () => {
  it('carries built indexes across an update so paid indexing work survives', async () => {
    const install = fakeInstall('0.5.1');
    mkdirSync(join(install, 'index', 'deadbeef'), { recursive: true });
    writeFileSync(join(install, 'index', 'deadbeef', 'index.json'), '{"version":1,"postings":{}}', 'utf-8');
    const res = await runUpdate({ mode: 'install' }, {}, makeDeps('v0.6.0', '0.6.0', V06_PAYLOAD), install);
    assert.ok(res.ok, res.message);
    assert.deepEqual(res.warnings ?? [], []);
    assert.equal(readFileSync(join(install, 'index', 'deadbeef', 'index.json'), 'utf-8'), '{"version":1,"postings":{}}');
  });

  it('preserves an oversized index/ tree in the recovery directory (BRK-004)', async () => {
    const install = fakeInstall('0.5.1');
    mkdirSync(join(install, 'index', 'bloated'), { recursive: true });
    writeFileSync(join(install, 'index', 'bloated', 'keep.json'), '{"version":1}');
    const fh = openSync(join(install, 'index', 'bloated', 'huge.bin'), 'w');
    ftruncateSync(fh, MAX_PRESERVED_INDEX_BYTES + 1);
    closeSync(fh);
    const res = await runUpdate({ mode: 'install' }, {}, makeDeps('v0.6.0', '0.6.0', V06_PAYLOAD), install);
    assert.ok(res.ok, res.message);
    assert.equal(res.warnings?.length, 1);
    assert.match(res.warnings?.[0] ?? '', /64 MB/);
    const recoveryName = /update-recovery[^\s'"]*/.exec(res.warnings?.[0] ?? '')?.[0] ?? '';
    assert.ok(recoveryName, 'the warning must point at the recovery directory');
    const recovery = join(dirname(install), recoveryName);
    assert.equal(existsSync(join(recovery, 'index', 'bloated', 'huge.bin')), true, 'the oversized index tree survives the update');
    assert.equal(existsSync(join(recovery, 'index', 'bloated', 'keep.json')), true);
    assert.equal(existsSync(join(install, 'index', 'bloated')), false); // not carried into the new install
  });
});

describe('snapshots/ preserve cap (BRK-004: undo history is user data)', () => {
  it('preserves an oversized snapshots/ tree in the recovery directory', async () => {
    const install = fakeInstall('0.5.1');
    writeFileSync(join(install, 'snapshots', 't1.json'), '{"goal":"precious undo history"}');
    const fh = openSync(join(install, 'snapshots', 'huge.bin'), 'w');
    ftruncateSync(fh, MAX_PRESERVED_SNAPSHOT_BYTES + 1);
    closeSync(fh);
    const res = await runUpdate({ mode: 'install' }, {}, makeDeps('v0.6.0', '0.6.0', V06_PAYLOAD), install);
    assert.ok(res.ok, res.message);
    assert.equal(res.warnings?.length, 1);
    assert.match(res.warnings?.[0] ?? '', /64 MB/);
    const recoveryName = /update-recovery[^\s'"]*/.exec(res.warnings?.[0] ?? '')?.[0] ?? '';
    assert.ok(recoveryName, 'the warning must point at the recovery directory');
    const recovery = join(dirname(install), recoveryName);
    assert.equal(
      readFileSync(join(recovery, 'snapshots', 't1.json'), 'utf-8'),
      '{"goal":"precious undo history"}',
      'undo history survives the update',
    );
  });
});

describe('stale-backup recovery + commit marker (review F-02/F-15)', () => {
  it('drops the backup when the previous update committed (.update-state.json)', () => {
    const install = fakeInstall('0.6.0');
    writeFileSync(join(install, '.update-state.json'), '{"committed":true,"tag":"v0.6.0"}\n');
    const backup = `${install}.old`;
    mkdirSync(backup);
    writeFileSync(join(backup, 'junk.txt'), 'junk');
    assert.equal(recoverStaleBackup(backup, install), 'leftover-dropped');
    assert.equal(existsSync(backup), false);
    assert.equal(readFileSync(join(install, 'package.json'), 'utf-8'), JSON.stringify({ name: 'broke', version: '0.6.0' }));
  });

  it('drops the backup for a complete LEGACY install (.deployed-version, no marker)', () => {
    const install = fakeInstall('0.5.9');
    writeFileSync(join(install, '.deployed-version'), 'v0.5.9\n'); // deploy.ps1 / old updater signature
    const backup = `${install}.old`;
    mkdirSync(backup);
    writeFileSync(join(backup, 'junk.txt'), 'junk');
    assert.equal(recoverStaleBackup(backup, install), 'leftover-dropped', 'legacy behavior preserved - no surprise rollback');
    assert.equal(existsSync(backup), false);
  });

  it('RESTORES the backup when the install dir is partial (crash mid-copy)', () => {
    const install = join(tmp, `partial-${Math.random().toString(36).slice(2)}`);
    mkdirSync(install);
    writeFileSync(join(install, 'half-copied.txt'), 'trunca'); // partial payload, no markers
    const backup = `${install}.old`;
    mkdirSync(backup);
    writeFileSync(join(backup, 'package.json'), '{"name":"broke"}');
    writeFileSync(join(backup, '.deployed-version'), 'v0.5.0\n');
    assert.equal(recoverStaleBackup(backup, install), 'restored');
    assert.equal(existsSync(backup), false);
    assert.equal(readFileSync(join(install, 'package.json'), 'utf-8'), '{"name":"broke"}');
    assert.equal(existsSync(join(install, 'half-copied.txt')), false, 'the partial copy is gone');
  });

  it('restores via merge-copy when the partial dir is locked (Windows EPERM)', () => {
    const install = join(tmp, `locked-${Math.random().toString(36).slice(2)}`);
    mkdirSync(install);
    writeFileSync(join(install, 'partial-file.txt'), 'junk');
    const lockPath = join(install, 'locked-extra.txt');
    const lock = openSync(lockPath, 'w'); // an open handle pins rmSync on win32
    try {
      const backup = `${install}.old`;
      mkdirSync(backup);
      writeFileSync(join(backup, 'restored.txt'), 'previous');
      assert.equal(recoverStaleBackup(backup, install), 'restored');
      assert.equal(readFileSync(join(install, 'restored.txt'), 'utf-8'), 'previous');
      assert.equal(existsSync(join(install, 'partial-file.txt')), false, 'partial content is overwritten/removed');
      assert.equal(existsSync(backup), false);
    } finally {
      closeSync(lock);
    }
  });

  it('swapInstallDirectory and replaceInstallationInPlace write the commit marker last', () => {
    const installA = join(tmp, `marker-swap-${Math.random().toString(36).slice(2)}`);
    mkdirSync(installA);
    writeFileSync(join(installA, 'old.txt'), 'old');
    const payloadA = join(tmp, `marker-swap-p-${Math.random().toString(36).slice(2)}`);
    mkdirSync(payloadA);
    writeFileSync(join(payloadA, 'new.txt'), 'new');
    assert.equal(swapInstallDirectory(installA, payloadA, 'v9.8.7'), 'swapped');
    const markerA = JSON.parse(readFileSync(join(installA, '.update-state.json'), 'utf-8')) as { committed: boolean; tag: string };
    assert.equal(markerA.committed, true);
    assert.equal(markerA.tag, 'v9.8.7');

    const installB = join(tmp, `marker-inplace-${Math.random().toString(36).slice(2)}`);
    mkdirSync(installB);
    writeFileSync(join(installB, 'old.txt'), 'old');
    const payloadB = join(tmp, `marker-inplace-p-${Math.random().toString(36).slice(2)}`);
    mkdirSync(payloadB);
    writeFileSync(join(payloadB, 'new.txt'), 'new');
    replaceInstallationInPlace(installB, payloadB, 'v9.8.6');
    const markerB = JSON.parse(readFileSync(join(installB, '.update-state.json'), 'utf-8')) as { committed: boolean; tag: string };
    assert.equal(markerB.committed, true);
    assert.equal(markerB.tag, 'v9.8.6');
  });

  it('routes the PRIMARY swap move through the injectable/retrying rename (review F-15)', () => {
    const install = join(tmp, `retry-${Math.random().toString(36).slice(2)}`);
    mkdirSync(install);
    writeFileSync(join(install, 'old.txt'), 'old');
    const payload = join(tmp, `retry-p-${Math.random().toString(36).slice(2)}`);
    mkdirSync(payload);
    writeFileSync(join(payload, 'new.txt'), 'new');
    // Spy: the primary install->backup move MUST go through doRename (the
    // retrying abstraction). The old code called raw renameSync for it, so a
    // transient EPERM skipped the retry strategy and escalated to the
    // destructive in-place path immediately.
    const calls: Array<[string, string]> = [];
    const result = swapInstallDirectory(install, payload, 'v1.2.3', {
      rename: (from, to) => {
        calls.push([from, to]);
        renameSync(from, to);
      },
    });
    assert.equal(result, 'swapped');
    assert.equal(calls.length, 1, 'the swap path performs exactly one rename');
    assert.equal(calls[0][0], install, 'the primary move starts at the install dir');
    assert.equal(calls[0][1], `${install}.old`, 'the primary move targets the backup');
    assert.equal(readFileSync(join(install, 'new.txt'), 'utf-8'), 'new');
  });
});

describe('streamResponseToFileWithCap (review F-11)', () => {
  function streamOf(chunks: Uint8Array[]): ReadableStream<Uint8Array> {
    return new ReadableStream<Uint8Array>({
      start(controller) {
        for (const c of chunks) controller.enqueue(c);
        controller.close();
      },
    });
  }
  const res = (body: ReadableStream<Uint8Array> | null, contentLength: string | null = null) => ({
    ok: true,
    status: 200,
    headers: { get: (name: string) => (name.toLowerCase() === 'content-length' ? contentLength : null) },
    body,
  });

  it('writes the full body to disk when it fits the cap', async () => {
    const dest = join(tmp, `stream-ok-${Math.random().toString(36).slice(2)}.bin`);
    await streamResponseToFileWithCap(res(streamOf([new Uint8Array([1, 2, 3]), new Uint8Array([4, 5])])), dest, 10);
    assert.deepEqual([...readFileSync(dest)], [1, 2, 3, 4, 5]);
  });

  it('rejects via Content-Length pre-check before reading a byte', async () => {
    const dest = join(tmp, `stream-cl-${Math.random().toString(36).slice(2)}.bin`);
    await assert.rejects(
      streamResponseToFileWithCap(res(streamOf([new Uint8Array([1])]), '999999'), dest, 10),
      /Content-Length pre-check/,
    );
    assert.equal(existsSync(dest), false, 'nothing was written');
  });

  it('aborts MID-STREAM when the body exceeds the cap (no full buffering)', async () => {
    const dest = join(tmp, `stream-big-${Math.random().toString(36).slice(2)}.bin`);
    await assert.rejects(
      streamResponseToFileWithCap(res(streamOf([new Uint8Array(6).fill(1), new Uint8Array(6).fill(2)])), dest, 10),
      /mid-stream/,
    );
    assert.equal(readFileSync(dest).byteLength, 6, 'only the written prefix is on disk');
  });

  it('refuses HTTP errors and empty bodies like the old buffered path', async () => {
    const dest = join(tmp, `stream-err-${Math.random().toString(36).slice(2)}.bin`);
    await assert.rejects(streamResponseToFileWithCap({ ...res(null), ok: false, status: 404 }, dest, 10), /HTTP 404/);
    await assert.rejects(streamResponseToFileWithCap({ ...res(null) }, dest, 10), /empty response body/);
    assert.equal(existsSync(dest), false);
  });
});

// ---------------------------------------------------------------------------
// BRK-005 (external review 2026-08-29): a failure AFTER the commit marker
// must never be reported as "the installed version is unchanged".
// ---------------------------------------------------------------------------

describe('post-commit failure honesty (BRK-005)', () => {
  it('reports COMMITTED when the marker of THIS run exists and a post-commit step failed', () => {
    const install = fakeInstall('0.5.1');
    writeFileSync(join(install, '.update-state.json'), '{"committed":true,"tag":"v0.6.0"}\n', 'utf-8');
    const res = mapUpdateFailure(new Error('cleanup exploded'), install, '0.5.1', 'v0.6.0');
    assert.equal(res.ok, true, 'a committed update is not a failed update');
    assert.equal(res.updated, true);
    assert.equal(res.targetVersion, '0.6.0');
    assert.match(res.message, /COMMITTED/);
    assert.match(res.message, /cleanup exploded/);
  });

  it('reports unchanged when no marker of this run exists (pre-commit failure)', () => {
    const install = fakeInstall('0.5.1');
    // A marker from a PREVIOUS update (old tag) does not count for this run.
    writeFileSync(join(install, '.update-state.json'), '{"committed":true,"tag":"v0.5.0"}\n', 'utf-8');
    const res = mapUpdateFailure(new Error('download died'), install, '0.5.1', 'v0.6.0');
    assert.equal(res.ok, false);
    assert.equal(res.updated, false);
    assert.match(res.message, /unchanged/);
  });

  // M1 (external review): the unit above passes the tag explicitly, so it
  // could never catch a WIRING defect. An inner `let targetTag` shadowed the
  // outer one for the whole try block; the catch sits outside that scope and
  // therefore always read the never-assigned '' - making the BRK-005 safety
  // net dead code. This test goes through runUpdate, the public entry point.
  it('runUpdate wires the resolved targetTag into the post-commit report', async () => {
    const install = fakeInstall('0.5.1');
    const calls: FakeCalls = { downloads: [], npmCiDirs: [] };
    const deps = makeDeps('v0.6.0', '0.6.0', V06_PAYLOAD, { calls });
    // Simulate "the commit marker of THIS run landed, then a later step
    // exploded" - the exact window the safety net exists for.
    deps.runNpmCi = async () => {
      writeFileSync(join(install, '.update-state.json'), '{"committed":true,"tag":"v0.6.0"}\n', 'utf-8');
      throw new Error('post-commit step exploded');
    };

    const res = await runUpdate({ mode: 'install' }, {}, deps, install);

    assert.equal(res.ok, true, 'a committed update must never be reported as a failed one');
    assert.equal(res.updated, true);
    assert.equal(res.targetVersion, '0.6.0', 'the resolved tag reached the report');
    assert.match(res.message, /COMMITTED/);
    assert.match(res.message, /post-commit step exploded/);
  });

  it('runUpdate reports unchanged for a pre-commit failure with no marker', async () => {
    const install = fakeInstall('0.5.1');
    const calls: FakeCalls = { downloads: [], npmCiDirs: [] };
    const deps = makeDeps('v0.6.0', '0.6.0', V06_PAYLOAD, { calls, failNpm: new Error('npm ci exploded') });

    const res = await runUpdate({ mode: 'install' }, {}, deps, install);

    assert.equal(res.ok, false, 'without a marker this really is a failed update');
    assert.match(res.message, /unchanged/);
    assert.doesNotMatch(res.message, /COMMITTED/);
  });
});

// ---------------------------------------------------------------------------
// BRK-010: cross-process update lock.
// ---------------------------------------------------------------------------

describe('update lock (BRK-010)', () => {
  it('AUD-02: holds its owner lock outside the installation throughout staging', async () => {
    const install = fakeInstall('0.5.1');
    const deps = makeDeps('v0.6.0', '0.6.0', V06_PAYLOAD);
    const stage = deps.runNpmCi;
    deps.runNpmCi = async (dir) => {
      assert.ok(existsSync(`${install}.update.lock`), 'stable sibling lock must already exist');
      const owner = JSON.parse(readFileSync(`${install}.update.lock`, 'utf-8'));
      assert.equal(owner.pid, process.pid);
      assert.equal(typeof owner.token, 'string');
      await stage(dir);
    };
    const result = await runUpdate({ mode: 'install' }, {}, deps, install);
    assert.ok(result.ok, result.message);
    assert.equal(existsSync(`${install}.update.lock`), false);
  });
  it('fails when another live process holds the lock', async () => {
    const install = fakeInstall('0.5.1');
    writeFileSync(join(install, '.update.lock'), `${process.pid}\n`, 'utf-8');
    const res = await runUpdate({ mode: 'install' }, {}, makeDeps('v0.6.0', '0.6.0', V06_PAYLOAD), install);
    assert.equal(res.ok, false);
    assert.match(res.message, /another broke update/i);
    assert.match(readFileSync(join(install, 'index.ts'), 'utf-8'), /^\/\/ v0\.5\.1$/, 'nothing was touched');
  });

  it('takes over a stale lock from a dead process', async () => {
    const install = fakeInstall('0.5.1');
    writeFileSync(join(install, '.update.lock'), '999999999\n', 'utf-8');
    const res = await runUpdate({ mode: 'install' }, {}, makeDeps('v0.6.0', '0.6.0', V06_PAYLOAD), install);
    assert.ok(res.ok, res.message);
  });

  it('removes its own lock after a successful update', async () => {
    const install = fakeInstall('0.5.1');
    const res = await runUpdate({ mode: 'install' }, {}, makeDeps('v0.6.0', '0.6.0', V06_PAYLOAD), install);
    assert.ok(res.ok, res.message);
    assert.equal(existsSync(join(install, '.update.lock')), false, 'the lock must not linger');
  });

  it('never reuses the old node_modules (BRK-009): npm ci always rebuilds them', async () => {
    const install = fakeInstall('0.5.1');
    // Old node_modules with a planted artifact that must NOT survive.
    writeFileSync(join(install, 'node_modules', 'stale-payload.txt'), 'old install artifact', 'utf-8');
    const calls: FakeCalls = { downloads: [], npmCiDirs: [] };
    const res = await runUpdate({ mode: 'install' }, {}, makeDeps('v0.6.0', '0.6.0', V06_PAYLOAD, { calls }), install);
    assert.ok(res.ok, res.message);
    assert.equal(calls.npmCiDirs.length, 1, 'npm ci runs on every install, lockfile change or not');
    assert.equal(existsSync(join(install, 'node_modules', 'stale-payload.txt')), false, 'old node_modules must not survive');
    assert.equal(existsSync(join(install, 'node_modules', 'fresh.js')), true, 'fresh dependencies installed');
  });
});
