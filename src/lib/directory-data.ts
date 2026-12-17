// The App Directory's data (#20). The snapshot, src/lib/directory.json, names private repositories of other organisations, so it
// is NEVER committed (.gitignore): `node scripts/build-directory.mjs` writes it on the machine that builds the app, and the build
// keeps it inside the server bundle only. Without a snapshot, the page says so and shows nothing.
import example from './directory.example.json' with { type: 'json' };

const snapshot = import.meta.glob<unknown>('./directory.json', { eager: true, import: 'default' });
const found = Object.values(snapshot);

export const snapshotMissing = found.length === 0;
export const directoryData: unknown = found.length ? found[0] : example;
