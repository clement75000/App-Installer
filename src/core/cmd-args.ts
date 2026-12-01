/**
 * Arguments passed to a program through `cmd.exe /c` (how Node runs a `.cmd` shim such as pnpm on
 * Windows). cmd.exe reads `& | < > ^ % ! ( ) "` and line breaks as its own syntax, so an argument
 * holding one could run another command. The packaging script only passes fixed flags and paths it
 * builds itself; this refuses anything else rather than trying to quote it.
 */
const CMD_SPECIAL = /[&|<>^%!()"\r\n]/;

/** `args` unchanged, or an error naming the first argument cmd.exe would interpret. */
export function cmdSafeArgs(args: readonly string[]): readonly string[] {
  const unsafe = args.find((arg) => CMD_SPECIAL.test(arg));
  if (unsafe !== undefined) {
    throw new Error(`refusing to pass ${JSON.stringify(unsafe)} through cmd.exe`);
  }
  return args;
}
