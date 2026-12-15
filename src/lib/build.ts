// Which build is running, for the dashboard. The values are set when the build is made (vite.config.ts) and are not secret.

export interface BuildInfo {
  /** package.json version. */
  version: string;
  /** Short git commit of the build, or "unknown" outside a git checkout. */
  commit: string;
  /** ISO time the build was made. */
  builtAt: string;
}

/** Shapes the build-time values, falling back to safe text when one is missing or malformed. */
export function buildInfo(version?: string, commit?: string, builtAt?: string): BuildInfo {
  return {
    version: version && /^[\w.+-]{1,40}$/.test(version) ? version : 'unknown',
    commit: commit && /^[0-9a-f]{4,40}$/i.test(commit) ? commit.slice(0, 7) : 'unknown',
    builtAt: builtAt && !Number.isNaN(Date.parse(builtAt)) ? new Date(builtAt).toISOString() : 'unknown'
  };
}
