#!/usr/bin/env node
/**
 * Release body generator (release workflow, trusted main code).
 *
 * Builds the GitHub release notes for a tag from the TAGGED tree, so a release
 * body is never just gh's auto-generated "Full Changelog" line and never
 * compares against a tag that was never published (v1.4.1 was tagged but its
 * release workflow failed the audit gate - `--generate-notes` listed the whole
 * v1.4.1..v1.4.2 range as if nothing had happened).
 *
 * Sources, in order:
 *   1. docs/releases/<version>.md - the section under "## Release notes"
 *      (internal sections such as "## Verification" stay out of the body),
 *   2. CHANGELOG.md - the "## [<version>]" section.
 * Relative markdown links are rewritten to tag-pinned GitHub URLs; the compare
 * link uses the newest PUBLISHED tag below the current one, not the previous
 * git tag.
 *
 * Usage:
 *   node scripts/release-notes.mjs --tag vX.Y.Z --repo owner/name \
 *     [--root DIR] [--published-tags FILE] [--out FILE]
 *
 * Exit codes: 0 written, 1 bad usage or no release notes found.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

const TAG_RE = /^v(\d+\.\d+\.\d+)$/;
const REPO_RE = /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/;

function fail(message) {
  console.error(`release-notes: ${message}`);
  process.exit(1);
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const raw = argv[i];
    if (!raw.startsWith('--')) fail(`unexpected argument "${raw}"`);
    const key = raw.slice(2);
    const value = argv[i + 1];
    if (value === undefined || value.startsWith('--')) fail(`missing value for --${key}`);
    out[key] = value;
    i += 1;
  }
  return out;
}

/** Lines of the section that starts at `headingRe`, up to the next `## ` line. */
function sectionBody(text, headingRe) {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((line) => headingRe.test(line));
  if (start === -1) return null;
  const body = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^##\s/.test(lines[i])) break;
    body.push(lines[i]);
  }
  return body.join('\n').trim();
}

/**
 * Tag-pinned GitHub URL for a relative markdown target.
 * Absolute URLs, mail links and in-page anchors are returned unchanged.
 */
function rewriteLink(target, { repo, tag, root, sourceFile }) {
  if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('#')) return target;
  const hashAt = target.indexOf('#');
  const rawPath = hashAt === -1 ? target : target.slice(0, hashAt);
  const anchor = hashAt === -1 ? '' : target.slice(hashAt);
  if (!rawPath) return target;
  const absolute = resolve(dirname(sourceFile), rawPath);
  const rel = relative(root, absolute).split(sep).join('/');
  return `https://github.com/${repo}/blob/${tag}/${rel}${anchor}`;
}

function rewriteLinks(text, options) {
  return text.replace(/\]\(([^)\s]+)\)/g, (whole, target) => `](${rewriteLink(target, options)})`);
}

/** Newest published tag strictly below `tag`, or null. */
function previousPublishedTag(published, tag) {
  const current = TAG_RE.exec(tag)[1].split('.').map(Number);
  let best = null;
  let bestParts = null;
  for (const candidate of published) {
    const match = TAG_RE.exec(candidate);
    if (!match || candidate === tag) continue;
    const parts = match[1].split('.').map(Number);
    let cmp = 0;
    for (let i = 0; i < 3 && cmp === 0; i += 1) cmp = parts[i] - current[i];
    if (cmp >= 0) continue;
    if (!bestParts || compareParts(parts, bestParts) > 0) {
      best = candidate;
      bestParts = parts;
    }
  }
  return best;
}

function compareParts(a, b) {
  for (let i = 0; i < 3; i += 1) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

function readPublishedTags(file) {
  if (!file) return [];
  if (!existsSync(file)) {
    console.error(`release-notes: ${file} not found - the compare link will be omitted`);
    return [];
  }
  return readFileSync(file, 'utf-8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'));
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const tag = args.tag;
  if (!tag || !TAG_RE.test(tag)) fail(`--tag must be vX.Y.Z (got: ${tag ?? 'nothing'})`);
  const repo = args.repo;
  if (!repo || !REPO_RE.test(repo)) fail(`--repo must be owner/name (got: ${repo ?? 'nothing'})`);
  const root = resolve(args.root ?? '.');
  const version = TAG_RE.exec(tag)[1];

  let body = null;
  let sourceFile = null;

  const releaseDoc = join(root, 'docs', 'releases', `${version}.md`);
  if (existsSync(releaseDoc)) {
    body = sectionBody(readFileSync(releaseDoc, 'utf-8'), /^##\s+Release notes\s*$/i);
    if (body) sourceFile = releaseDoc;
  }
  if (!body) {
    const changelog = join(root, 'CHANGELOG.md');
    if (existsSync(changelog)) {
      const escaped = version.replace(/\./g, '\\.');
      body = sectionBody(readFileSync(changelog, 'utf-8'), new RegExp(`^## \\[${escaped}\\]`));
      if (body) sourceFile = changelog;
    }
  }
  if (!body) {
    fail(`no release notes for ${version}: neither docs/releases/${version}.md ("## Release notes") nor a "## [${version}]" CHANGELOG section exists`);
  }

  body = rewriteLinks(body, { repo, tag, root, sourceFile });

  const previous = previousPublishedTag(readPublishedTags(args['published-tags']), tag);
  if (previous) {
    body += `\n\n**Full changelog:** https://github.com/${repo}/compare/${previous}...${tag}`;
  }
  const text = `${body}\n`;

  if (args.out) {
    writeFileSync(args.out, text, 'utf-8');
    console.log(`release-notes: wrote ${args.out} (${text.length} chars, source ${relative(root, sourceFile)}, previous published ${previous ?? 'none'})`);
  } else {
    process.stdout.write(text);
  }
}

main();
