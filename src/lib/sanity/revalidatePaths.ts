export interface RevalidateWebhookPayload {
  _id?: string;
  _type?: string;
  slug?: string | { current?: string } | null;
  previousSlug?: string | null;
  relatedPages?: string[] | null;
}

const GLOBAL_TYPES = new Set(['announcementBar', 'siteNavigation', 'siteFooter']);

const SINGLETON_PATHS: Record<string, string[]> = {
  homepageContent: ['/'],
  aboutContent: ['/about'],
  careersContent: ['/careers'],
  ingredientsContent: ['/ingredients'],
  pressPage: ['/press'],
  pressItem: ['/press'],
  reviewsPage: ['/reviews'],
  testimonial: ['/'],
};

const CATERING_PATHS = [
  '/catering',
  '/catering/corporate',
  '/catering/office-lunches',
  '/catering/meetings',
  '/catering/events',
  '/catering/parties',
  '/catering/schools',
  '/catering/large-groups',
];

const LOCATION_PATHS = [
  '/locations',
  '/locations/kailua',
  '/locations/kahala',
  '/locations/kaneohe',
  '/locations/kapolei',
  '/locations/mililani',
  '/locations/pearlridge',
  '/locations/keeaumoku',
];

const MENU_PATHS = [
  '/',
  '/menu',
  '/menu/salads',
  '/menu/design-your-own-salad',
  '/menu/wraps-subs',
  '/menu/soups',
  '/menu/drinks',
  '/menu/vegetarian',
  '/menu/healthy-options',
  '/menu/misc',
];

function extractSlug(payload: RevalidateWebhookPayload, idPrefix?: string): string | null {
  const raw = typeof payload.slug === 'string' ? payload.slug : payload.slug?.current;
  const cleaned = raw?.trim().replace(/^\/+|\/+$/g, '');
  if (cleaned) return cleaned;
  if (idPrefix && payload._id?.startsWith(idPrefix)) {
    const fromId = payload._id.slice(idPrefix.length).trim();
    if (fromId) return fromId;
  }
  return null;
}

function normalizePath(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

/**
 * Maps a Sanity webhook payload to the affected site paths.
 * Returns `null` when all public paths should be revalidated (global docs or unknown payloads).
 */
export function resolveRevalidatePaths(payload: RevalidateWebhookPayload | null | undefined): string[] | null {
  const type = payload?._type?.trim();
  if (!type || GLOBAL_TYPES.has(type)) return null;

  if (SINGLETON_PATHS[type]) return SINGLETON_PATHS[type];

  switch (type) {
    case 'cateringContent':
      return CATERING_PATHS;

    case 'cateringSubpage': {
      const slug = extractSlug(payload!, 'singleton-catering-');
      return slug ? ['/catering', `/catering/${slug}`] : CATERING_PATHS;
    }

    case 'locationsContent':
      return LOCATION_PATHS;

    case 'locationPage': {
      const slug = extractSlug(payload!, 'singleton-location-');
      return slug
        ? ['/', '/locations', '/order-online', `/locations/${slug}`]
        : ['/', '/order-online', ...LOCATION_PATHS];
    }

    case 'menuHub':
    case 'menuCategory':
    case 'menuItem':
    case 'menuPagesContent':
      return MENU_PATHS;

    case 'menuSubpage': {
      const slug = extractSlug(payload!, 'singleton-menu-');
      return slug ? [`/menu/${slug}`] : MENU_PATHS;
    }

    case 'interiorPage': {
      const slug = extractSlug(payload!, 'singleton-interior-');
      return slug ? [`/${slug}`] : null;
    }

    case 'legalPage': {
      const slug = extractSlug(payload!, 'singleton-legal-');
      return slug ? [`/${slug}`] : null;
    }

    case 'blogPost': {
      const paths = ['/blog', '/rss.xml'];
      const slug = extractSlug(payload!);
      if (slug) paths.push(`/blog/${slug.replace(/^blog\//, '')}`);
      const prev = payload?.previousSlug?.trim().replace(/^\/+|\/+$/g, '');
      if (prev) paths.push(`/blog/${prev.replace(/^blog\//, '')}`);
      for (const rel of payload?.relatedPages ?? []) {
        const p = normalizePath(rel);
        if (p) paths.push(p);
      }
      return paths;
    }

    default:
      return null;
  }
}
