/**
 * Parse `--key=value`, `--key value` and `--flag` CLI arguments into a map.
 * Positional arguments and values starting with `--` are ignored.
 */
export function parseArgs(argv = process.argv.slice(2)): Map<string, string> {
  const args = new Map<string, string>();
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (!arg.startsWith("--")) continue;
    const [key, ...rest] = arg.slice(2).split("=");
    if (rest.length > 0) {
      args.set(key, rest.join("="));
    } else if (argv[index + 1] && !argv[index + 1].startsWith("--")) {
      args.set(key, argv[index + 1]);
      index += 1;
    } else {
      args.set(key, "");
    }
  }
  return args;
}
