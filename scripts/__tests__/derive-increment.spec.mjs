import { describe, expect, it } from 'vitest';
import { deriveIncrement, parseUnreleasedSections } from '../derive-increment.mjs';

/** Builds a CHANGELOG.md whose [Unreleased] section holds `body` */
function changelog(body) {
  return `# Changelog\n\nAll notable changes.\n\n## [Unreleased]\n\n${body}\n\n## [1.0.0] - 2026-01-01\n\n### Added\n\n- initial release\n`;
}

describe('parseUnreleasedSections', () => {
  it('collects each heading with the number of non-blank lines under it', () => {
    const sections = parseUnreleasedSections(changelog('### Added\n\n- one\n- two\n\n### Fixed\n\n- three'));

    expect(sections).toEqual([
      { heading: 'Added', entries: 2 },
      { heading: 'Fixed', entries: 1 },
    ]);
  });

  it('drops headings that have nothing written under them', () => {
    expect(parseUnreleasedSections(changelog('### Added\n\n### Fixed\n\n- real entry'))).toEqual([{ heading: 'Fixed', entries: 1 }]);
  });

  it('throws when content sits before the first heading', () => {
    expect(() => parseUnreleasedSections(changelog('Breaking: dropped an overload\n\n### Fixed\n\n- typo'))).toThrow(
      /not under a `### <Section>` heading/,
    );
  });

  it('points at the offending CHANGELOG.md line so it can be found', () => {
    // `## [Unreleased]` is on line 5 of the fixture, so its body starts on 6 and the prose is on 7
    expect(() => parseUnreleasedSections(changelog('Breaking: dropped an overload\n\n### Fixed\n\n- typo'))).toThrow(
      /CHANGELOG\.md:7: "Breaking: dropped an overload"/,
    );
  });

  it('does not throw on an empty [Unreleased]', () => {
    expect(parseUnreleasedSections(changelog(''))).toEqual([]);
  });

  it('does not read a heading inside a fenced code block as a section', () => {
    const body = '### Fixed\n\n- the parser, for example:\n\n```md\n### Breaking Changes\n\n- not a real entry\n```\n\n- another fix';

    expect(parseUnreleasedSections(changelog(body))).toEqual([{ heading: 'Fixed', entries: 6 }]);
    expect(deriveIncrement(changelog(body)).increment).toBe('patch');
  });

  it('handles tilde fences, indented fences and fences longer than three characters', () => {
    const tilde = '### Fixed\n\n- x\n\n~~~\n### Added\n```\n### Breaking Changes\n~~~';
    const indented = '### Fixed\n\n- x\n\n  ```md\n### Added\n  ```';
    const long = '### Fixed\n\n- x\n\n````md\n```\n### Breaking Changes\n```\n````';

    for (const body of [tilde, indented, long]) {
      expect(deriveIncrement(changelog(body)).increment).toBe('patch');
    }
  });

  it('does not read a heading inside an HTML comment as a section', () => {
    const body = '<!--\n### Breaking Changes\n\n- template for later\n-->\n\n### Fixed\n\n- typo <!-- ### Added -->';

    expect(parseUnreleasedSections(changelog(body))).toEqual([{ heading: 'Fixed', entries: 1 }]);
  });

  it('preserves headings between inline examples of comment delimiters', () => {
    const body = '### Fixed\n\n- Handle `<!--`\n\n### Breaking Changes\n\n- Remove `-->` support';
    expect(deriveIncrement(changelog(body)).increment).toBe('major');
  });

  it('matches equal backtick runs and still recognizes real comments', () => {
    const body = '### Fixed\n\n- Handle ``a ` <!--`` and `<!--`\n- stray ` <!--\n### Added\n- example\n-->';
    expect(deriveIncrement(changelog(body)).increment).toBe('patch');
  });

  it('treats a section holding only a comment as empty', () => {
    expect(parseUnreleasedSections(changelog('### Added\n\n<!-- nothing yet -->\n\n### Fixed\n\n- real entry'))).toEqual([
      { heading: 'Fixed', entries: 1 },
    ]);
  });

  it('does not end [Unreleased] at a `## ` line inside a code block or comment', () => {
    const body = '### Fixed\n\n```md\n## [9.9.9]\n```\n\n<!--\n## [8.8.8]\n-->\n\n### Added\n\n- a feature';

    expect(deriveIncrement(changelog(body)).increment).toBe('minor');
  });

  it('throws when a code fence or comment is never closed', () => {
    expect(() => parseUnreleasedSections(changelog('### Fixed\n\n- x\n\n```md\n### Breaking Changes'))).toThrow(
      /CHANGELOG\.md:11: this code fence is never closed/,
    );
    expect(() => parseUnreleasedSections(changelog('### Fixed\n\n- x\n\n<!-- ### Breaking Changes'))).toThrow(
      /CHANGELOG\.md:11: this HTML comment is never closed/,
    );
  });
});

describe('deriveIncrement', () => {
  it.each([
    ['### Breaking Changes\n\n- removed an API', 'major'],
    ['### Added\n\n- a feature', 'minor'],
    ['### Deprecated\n\n- an old API', 'minor'],
    ['### Fixed\n\n- a bug', 'patch'],
    ['### Changed\n\n- some internals', 'patch'],
  ])('derives %s -> %s', (body, expected) => {
    expect(deriveIncrement(changelog(body)).increment).toBe(expected);
  });

  it('takes the highest increment when several sections are present', () => {
    expect(deriveIncrement(changelog('### Fixed\n\n- a bug\n\n### Breaking Changes\n\n- removed an API')).increment).toBe('major');
  });

  it('rejects an unrecognized heading rather than guessing', () => {
    expect(() => deriveIncrement(changelog('### Housekeeping\n\n- tidied up'))).toThrow(/Unrecognized changelog section/);
  });

  it('reports an empty [Unreleased] as nothing to release', () => {
    expect(() => deriveIncrement(changelog(''))).toThrow(/is empty - there is nothing to release/);
  });

  it('reports headings that are all empty', () => {
    expect(() => deriveIncrement(changelog('### Added\n\n### Fixed'))).toThrow(/Every `### <Section>` heading in \[Unreleased\] is empty/);
  });

  it('surfaces unsectioned content instead of silently deriving a lower bump', () => {
    // The bug this guards: without the check this returns `patch`, dropping the breaking change
    expect(() => deriveIncrement(changelog('Breaking: dropped an overload\n\n### Fixed\n\n- typo'))).toThrow(
      /not under a `### <Section>` heading/,
    );
  });
});
