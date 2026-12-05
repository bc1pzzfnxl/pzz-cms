export interface D1QueryOptions {
  /** Run against the local Miniflare state instead of the remote database. */
  local?: boolean;
  /** Local state directory; Wrangler resolves it next to the config by default. */
  persistTo?: string;
}

/**
 * Run a SQL statement against the remote D1 database through
 * `bunx wrangler d1 execute`, using a Wrangler config that carries the real
 * database id (gitignored in deployments). Returns the rows of the first
 * statement result; throws on failure.
 */
export function d1Query<T>(sql: string, config: string, options: D1QueryOptions = {}): T[] {
  let lastError = "";
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const result = Bun.spawnSync(
      [
        "bunx",
        "wrangler",
        "d1",
        "execute",
        "DB",
        ...(options.local ? ["--local"] : ["--remote"]),
        ...(options.local && options.persistTo ? ["--persist-to", options.persistTo] : []),
        "--config",
        config,
        "--json",
        "--command",
        sql,
      ],
      { stdout: "pipe", stderr: "pipe" },
    );

    if (result.exitCode === 0) {
      const text = result.stdout.toString();
      const start = text.indexOf("[");
      if (start === -1) throw new Error(`Unexpected D1 output: ${text.slice(0, 200)}`);
      return (JSON.parse(text.slice(start))[0].results ?? []) as T[];
    }

    lastError = `${result.stderr.toString()}\n${result.stdout.toString()}`.trim();
    Bun.sleepSync(400);
  }
  throw new Error(`D1 query failed: ${sql}\n${lastError.slice(0, 800)}`);
}
