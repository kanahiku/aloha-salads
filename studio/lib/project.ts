/**
 * Keep in sync with src/lib/sanity/project.ts.
 * Studio cannot import from the Astro app, so the lock lives in both places.
 */
export const ALOHA_SANITY_PROJECT_ID = 'sys9vj6r';

export function alohaSanityProjectId(fromEnv: string | undefined): string {
  const projectId = fromEnv?.trim() ?? '';
  if (projectId && projectId !== ALOHA_SANITY_PROJECT_ID) {
    throw new Error(
      `Refusing Sanity project "${projectId}". Aloha Salads Studio is locked to ${ALOHA_SANITY_PROJECT_ID}. Do not deploy or log this Studio into another project.`
    );
  }
  return ALOHA_SANITY_PROJECT_ID;
}
