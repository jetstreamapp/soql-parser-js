#!/usr/bin/env node
/**
 * Derives the semver increment for the next release from the `## [Unreleased]` section of
 * CHANGELOG.md, so the version follows the changes that were written down rather than
 * whoever starts the release picking a bump by hand.
 *
 * This file is shared verbatim by jetstreamapp/sf-formula-parser, jetstreamapp/soql-parser-js,
 * jetstreamapp/simple-excel and jetstreamapp/simple-xml - keep every copy in sync when changing
 * the rules.
 *
 * The vocabulary is Keep a Changelog's, plus `Breaking Changes` for majors:
 *
 *   major   ### Breaking Changes
 *   minor   ### Added, ### Deprecated
 *   patch   ### Fixed, ### Security, ### Changed, ### Removed
 *
 * Three deliberate choices:
 *
 * - Only headings are read. Scanning the body for a word like "BREAKING" looks convenient but
 *   fires on ordinary prose - an entry that merely mentions a breaking change, or describes
 *   this rule, would silently turn a patch into a major.
 * - An unrecognized heading is an error, not a guess. Guessing risks publishing a breaking
 *   change as a patch. Add the heading below, or pass the bump explicitly to `npm run release`.
 * - Content outside a heading is an error too, for the same reason: it is invisible to the rules
 *   above, so `Breaking: ...` written as loose prose would be dropped and released as a patch.
 *
 * Usage:
 *   node scripts/derive-increment.mjs             prints `major`, `minor` or `patch`
 *   node scripts/derive-increment.mjs --explain   prints the reasoning as well
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Matched against the heading lowercased and stripped of emoji and punctuation */
const SECTION_INCREMENTS = [
  [/^breaking changes?$/, 'major'],
  [/^(added|deprecated)$/, 'minor'],
  [/^(fixed|security|changed|removed)$/, 'patch'],
];

const RANK = { patch: 0, minor: 1, major: 2 };

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Strips emoji, punctuation and casing so `💥Breaking changes💥` matches `breaking changes` */
function normalizeHeading(heading) {
  return heading
    .replace(/[^a-z]+/gi, ' ')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function incrementForSection(heading) {
  const normalized = normalizeHeading(heading);
  for (const [pattern, increment] of SECTION_INCREMENTS) {
    if (pattern.test(normalized)) {
      return increment;
    }
  }
  throw new Error(
    `Unrecognized changelog section "### ${heading}" in [Unreleased].\n` +
      `  Use one of: Breaking Changes, Added, Deprecated, Changed, Removed, Fixed, Security.\n` +
      `  Internal or tooling-only entries belong under Changed.`,
  );
}

// Only matched backtick runs of equal length delimit inline code. A stray backtick
// must not hide a real comment later on the line.
function findCommentStart(line) {
  if (!line.includes('<!--')) return -1;
  for (const match of line.matchAll(/(?<!`)(`+)(?!`).*?(?<!`)\1(?!`)|<!--/g)) {
    if (match[0] === '<!--') return match.index;
  }
  return -1;
}

/**
 * Walks a Markdown document line by line, tracking the two block contexts in which a line that
 * looks like a heading is not one: fenced code and HTML comments. Without this, a changelog entry
 * that shows `### Breaking Changes` in a code example would be read as that section and turn a
 * patch into a major.
 *
 * Yields `{ lineNumber, text, code }` per line. `text` is the line with any HTML comment removed,
 * so a line that is only a comment comes back blank. `code` is true for the lines of a fenced
 * block, including the fences themselves - they are content, but never headings.
 *
 * Throws when a fence or comment is still open at the end of the document. It would hide
 * everything after it, including real headings, so there is no safe reading of what follows.
 */
function* scanMarkdown(markdown) {
  let fence = null;
  let commentLine = null;
  let lineNumber = 0;

  for (const line of markdown.split('\n')) {
    lineNumber += 1;

    if (fence) {
      const closing = line.match(/^\s*(`{3,}|~{3,})\s*$/);
      if (closing && closing[1][0] === fence.char && closing[1].length >= fence.length) {
        fence = null;
      }
      yield { lineNumber, text: line, code: true };
      continue;
    }

    let text = '';
    let rest = line;
    while (rest !== '') {
      if (commentLine !== null) {
        const end = rest.indexOf('-->');
        if (end === -1) {
          rest = '';
        } else {
          rest = rest.slice(end + 3);
          commentLine = null;
        }
      } else {
        const start = findCommentStart(rest);
        if (start === -1) {
          text += rest;
          rest = '';
        } else {
          text += rest.slice(0, start);
          rest = rest.slice(start + 4);
          commentLine = lineNumber;
        }
      }
    }

    const opening = text.match(/^\s*(`{3,}|~{3,})/);
    if (opening) {
      fence = { char: opening[1][0], length: opening[1].length, lineNumber };
    }
    yield { lineNumber, text, code: Boolean(opening) };
  }

  if (fence) {
    throw new Error(`CHANGELOG.md:${fence.lineNumber}: this code fence is never closed, so the sections after it cannot be read.`);
  }
  if (commentLine !== null) {
    throw new Error(`CHANGELOG.md:${commentLine}: this HTML comment is never closed, so the sections after it cannot be read.`);
  }
}

/**
 * Returns the `## [Unreleased]` section: its body as written, the 1-based line number that body
 * starts on so errors can point at a real CHANGELOG.md line, and the body's scanned lines.
 */
function findUnreleasedSection(changelog) {
  const rawLines = changelog.split('\n');
  let startLine = null;
  let endLine = rawLines.length + 1;
  const lines = [];

  for (const line of scanMarkdown(changelog)) {
    const isHeading = !line.code && line.text.startsWith('## ');
    if (startLine === null) {
      if (isHeading && line.text.startsWith('## [Unreleased]')) {
        startLine = line.lineNumber + 1;
      }
    } else if (isHeading) {
      endLine = line.lineNumber;
      break;
    } else {
      lines.push(line);
    }
  }

  if (startLine === null) {
    throw new Error('CHANGELOG.md has no `## [Unreleased]` section.');
  }
  return { body: rawLines.slice(startLine - 1, endLine - 1).join('\n'), startLine, lines };
}

/** Returns the body of the `## [Unreleased]` section, without its heading line */
export function readUnreleasedSection(changelog) {
  return findUnreleasedSection(changelog).body;
}

/**
 * Returns the `### ` sections of [Unreleased] that contain anything.
 *
 * Any non-blank line counts, not only list items - sections have been written as prose and as
 * tables, and skipping those could drop a `Breaking Changes` heading and turn a major into a
 * minor.
 *
 * Headings are only read outside fenced code and HTML comments (see scanMarkdown). The lines of a
 * code block count as content of the section they sit in; a comment counts as nothing.
 *
 * Throws when a non-blank line sits before the first `### ` heading. Ignoring it would derive the
 * bump from the remaining headings alone, so `Breaking: ...` written as loose prose above
 * `### Fixed` would publish as a patch.
 */
export function parseUnreleasedSections(changelog) {
  const { lines } = findUnreleasedSection(changelog);
  const sections = [];
  const unsectioned = [];
  let current = null;

  for (const { lineNumber, text, code } of lines) {
    const heading = code ? null : text.match(/^###\s+(.*\S)\s*$/);
    if (heading) {
      if (current) {
        sections.push(current);
      }
      current = { heading: heading[1], entries: 0 };
    } else if (text.trim() !== '') {
      if (current) {
        current.entries += 1;
      } else {
        unsectioned.push(`    CHANGELOG.md:${lineNumber}: "${text.trim()}"`);
      }
    }
  }
  if (current) {
    sections.push(current);
  }

  if (unsectioned.length > 0) {
    const shown = unsectioned.slice(0, 3);
    const more = unsectioned.length > shown.length ? `\n    (+${unsectioned.length - shown.length} more)` : '';
    throw new Error(
      'The [Unreleased] section has content that is not under a `### <Section>` heading, so the bump cannot be derived:\n' +
        shown.join('\n') +
        more +
        '\n  Move it under one of: Breaking Changes, Added, Deprecated, Changed, Removed, Fixed, Security.',
    );
  }

  return sections.filter(section => section.entries > 0);
}

export function deriveIncrement(changelog) {
  const unreleased = readUnreleasedSection(changelog);
  const sections = parseUnreleasedSections(changelog);

  if (sections.length === 0) {
    // Unsectioned content already threw in parseUnreleasedSections, so anything left here is
    // either an empty section or headings with nothing written under them
    throw new Error(
      unreleased.trim() === ''
        ? 'The [Unreleased] section of CHANGELOG.md is empty - there is nothing to release.'
        : 'Every `### <Section>` heading in [Unreleased] is empty, so there is nothing to release.\n' +
            '  Add entries under the heading, or remove the heading.',
    );
  }

  const resolved = sections.map(section => ({
    heading: section.heading,
    entries: section.entries,
    increment: incrementForSection(section.heading),
  }));
  const increment = resolved.reduce((highest, section) => (RANK[section.increment] > RANK[highest] ? section.increment : highest), 'patch');

  return { increment, sections: resolved };
}

export function nextVersion(version, increment) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!match) {
    throw new Error(`package.json version "${version}" is not a plain x.y.z version - pass an explicit version instead.`);
  }
  const [major, minor, patch] = match.slice(1).map(Number);
  if (increment === 'major') {
    return `${major + 1}.0.0`;
  }
  if (increment === 'minor') {
    return `${major}.${minor + 1}.0`;
  }
  return `${major}.${minor}.${patch + 1}`;
}

export function readChangelog() {
  return readFileSync(join(rootDir, 'CHANGELOG.md'), 'utf8');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const { increment, sections } = deriveIncrement(readChangelog());
    if (process.argv.includes('--explain')) {
      for (const section of sections) {
        console.log(`  ${section.heading} -> ${section.increment} (${section.entries} ${section.entries === 1 ? 'line' : 'lines'})`);
      }
      console.log(`  => ${increment}`);
    } else {
      console.log(increment);
    }
  } catch (error) {
    console.error(`\n  ${error.message}\n`);
    process.exit(1);
  }
}
