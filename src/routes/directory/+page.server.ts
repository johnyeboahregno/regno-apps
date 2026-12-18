import { buildTree, findEntry, parseDirectory } from '#lib/directory.ts';
import { directoryData, snapshotMissing } from '#lib/directory-data.ts';

// The App Directory (#20). The data is server-only (src/lib/directory-data.ts): it reaches a browser only inside the page of a
// signed-in member, because this route is not public (hooks.server.ts). ?repo=<org>/<name> selects one repository.
export const load = ({ url, locals }) => {
  const tree = buildTree(parseDirectory(directoryData));
  const [org = '', name = ''] = (url.searchParams.get('repo') ?? '').split('/');
  return { tree, selected: findEntry(tree, org, name), snapshotMissing, user: locals.user };
};
