import { defineCliConfig } from 'sanity/cli';

import { alohaSanityProjectId } from './lib/project';

export default defineCliConfig({
  api: {
    projectId: alohaSanityProjectId(process.env.SANITY_STUDIO_PROJECT_ID),
    dataset: process.env.SANITY_STUDIO_DATASET ?? 'production',
  },
  studioHost: process.env.SANITY_STUDIO_HOSTNAME ?? 'aloha-salads',
});
