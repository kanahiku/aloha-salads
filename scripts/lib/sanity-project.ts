/**
 * Aloha Salads' Sanity project. The id is public; tokens stay in env.
 * Scripts refuse any other id so a copied .env cannot export or write another client's project.
 */
export const ALOHA_SANITY_PROJECT_ID = 'sys9vj6r';
export const ALOHA_SITE_FOLDER = 'aloha-salads';

export function alohaSanityProjectId(fromEnv: string | undefined): string {
  const projectId = fromEnv?.trim() ?? '';
  if (projectId && projectId !== ALOHA_SANITY_PROJECT_ID) {
    throw new Error(`Refusing Sanity project "${projectId}". Aloha Salads is locked to ${ALOHA_SANITY_PROJECT_ID}.`);
  }
  return ALOHA_SANITY_PROJECT_ID;
}
