/**
 * Aloha Salads' Sanity project. Public id (it ships in the Studio bundle).
 * Tokens stay in env. A different id is a hard failure: this repo must not
 * read or write any other client's project, dataset, or Studio.
 *
 * Keep in sync with studio/lib/project.ts and scripts/lib/sanity-project.ts.
 */
export const ALOHA_SANITY_PROJECT_ID = 'sys9vj6r';

export function alohaSanityProjectId(fromEnv: string | undefined): string {
  const projectId = fromEnv?.trim() ?? '';
  if (projectId && projectId !== ALOHA_SANITY_PROJECT_ID) {
    throw new Error(
      `Refusing Sanity project "${projectId}". Aloha Salads is locked to ${ALOHA_SANITY_PROJECT_ID}. Do not point this repo at another Sanity project or Studio.`
    );
  }
  return ALOHA_SANITY_PROJECT_ID;
}
