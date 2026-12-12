import { execFileSync } from 'node:child_process';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('node:child_process', () => ({ execFileSync: vi.fn() }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetModules();
  execFileSync.mockReset();
});

it('aborts before dispatch when local and remote main advance together after planning', async () => {
  const original = 'a'.repeat(40);
  const updated = 'b'.repeat(40);
  let head = original;
  execFileSync.mockImplementation((command, args) => {
    switch ([command, ...args].join(' ')) {
      case 'gh auth status':
      case 'git status --porcelain':
      case 'git fetch origin main --quiet':
        return '';
      case 'git rev-parse --abbrev-ref HEAD':
        return 'main';
      case 'git rev-parse HEAD':
      case 'git rev-parse origin/main':
        return head;
      case `git show ${original}:package.json`:
        return '{"version":"1.0.0"}';
      case `git show ${original}:CHANGELOG.md`:
        head = updated;
        return '## [Unreleased]\n### Fixed\n- example';
      default:
        throw new Error(`Unexpected command: ${command} ${args.join(' ')}`);
    }
  });
  vi.spyOn(process, 'argv', 'get').mockReturnValue(['node', 'release.mjs', '--yes']);
  vi.spyOn(process, 'exit').mockImplementation(code => {
    throw new Error(`exit ${code}`);
  });
  vi.spyOn(console, 'log').mockImplementation(() => {});
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});

  await expect(import('../release.mjs')).rejects.toThrow('exit 1');
  expect(error).toHaveBeenCalledWith(expect.stringContaining('main changed after the release plan'));
  expect(execFileSync.mock.calls.some(([command, args]) => command === 'gh' && args[0] === 'workflow')).toBe(false);
});
