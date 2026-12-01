import { describe, expect, it } from 'vitest';
import { cmdSafeArgs } from './cmd-args.ts';

describe('cmdSafeArgs', () => {
  it('passes the flags and Windows paths the packaging script uses', () => {
    const args = [
      'deploy',
      '--prod',
      '--filter',
      '@remote-cockpit/api',
      '--config.node-linker=hoisted',
      'D:\\a\\App-Installer\\out\\staging\\server',
      'C:\\Program Files\\x',
    ];
    expect(cmdSafeArgs(args)).toEqual(args);
  });

  it.each([
    'a & calc',
    'x | y',
    'out>file',
    'in<file',
    '^x',
    '%PATH%',
    '!x!',
    '(x)',
    '"x"',
    'a\nb',
  ])('refuses %j, which cmd.exe would interpret', (arg) => {
    expect(() => cmdSafeArgs(['deploy', arg])).toThrow(/refusing to pass/);
  });
});
