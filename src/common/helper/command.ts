/**
 * Retrieves the value of a command-line argument passed in the format `--key=value`.
 *
 * @param command - The argument flag to search for (e.g. '--filePath').
 * @returns The parsed value string, or undefined if not provided.
 */
export function getValueOfCommand(command: string): string | undefined {
  const commands = process.argv;
  for (const com of commands || []) {
    const [keys, value] = com?.split?.('=');
    if (keys === command) {
      return value;
    }
  }
  return undefined;
}

/**
 * Returns all positional arguments after the sub-command, ignoring flags such as `--provider=google`.
 *
 * @returns Positional arguments in the order they were passed.
 */
export function getPositionalArguments(): string[] {
  return process.argv.slice(3).filter((arg) => Boolean(arg) && !arg.startsWith('-'));
}

/**
 * Returns the first positional argument after the sub-command, ignoring flags such as `--provider=google`.
 *
 * @returns The first positional argument, or undefined if none was provided.
 */
export function getPositionalArgument(): string | undefined {
  return getPositionalArguments()[0];
}
