export const prerender = false;

import type { APIRoute } from 'astro';
import { timingSafeEqual } from 'node:crypto';
import { getPublicContentPaths } from '~/lib/content';
import { resolveRevalidatePaths, type RevalidateWebhookPayload } from '~/lib/sanity/revalidatePaths';

/**
 * Sanity webhook (Manage → API → Webhooks):
 * URL: https://www.alohasalads.com/api/revalidate
 * Method: POST
 * Header: Authorization: Bearer <SANITY_REVALIDATE_SECRET>
 * Trigger: Create / Update / Delete
 * Filter: !(_id in path("drafts.**"))
 * Projection: {_id,_type,"slug": coalesce(slug.current, slug),previousSlug,relatedPages}
 *
 * On publish, this refreshes only the affected cached HTML (ISR) paths
 * (or all public paths for global documents / unknown payloads).
 */

function secretsEqual(provided: string, expected: string) {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length || a.length === 0) return false;
  return timingSafeEqual(a, b);
}

function bearerToken(request: Request) {
  const header = request.headers.get('authorization') || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (match?.[1]) return match[1].trim();
  return (
    request.headers.get('x-revalidate-secret')?.trim() || new URL(request.url).searchParams.get('secret')?.trim() || ''
  );
}

function asPath(path: string) {
  const trimmed = path.trim();
  if (!trimmed) return '/';
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

/**
 * Expand every non-root path into both no-slash and trailing-slash variants
 * because Vercel ISR caches `/path` and `/path/` under separate keys.
 */
function expandSlashVariants(rawPaths: string[]): string[] {
  const expanded = new Set<string>();
  for (const raw of rawPaths) {
    const normalized = asPath(raw);
    const withoutSlash = normalized.replace(/\/+$/, '');
    if (!withoutSlash) {
      expanded.add('/');
      continue;
    }
    expanded.add(withoutSlash);
    const lastSegment = withoutSlash.slice(withoutSlash.lastIndexOf('/') + 1);
    if (!lastSegment.includes('.')) {
      expanded.add(`${withoutSlash}/`);
    }
  }
  return [...expanded];
}

const REVALIDATE_BATCH_SIZE = 10;

async function revalidatePath(origin: string, path: string, bypassToken: string) {
  const url = new URL(asPath(path), origin).toString();
  const response = await fetch(url, {
    method: 'HEAD',
    headers: { 'x-prerender-revalidate': bypassToken },
    redirect: 'manual',
  });
  return {
    path: asPath(path),
    status: response.status,
    cache: response.headers.get('x-vercel-cache'),
  };
}

export const POST: APIRoute = async ({ request }) => {
  const secret = import.meta.env.SANITY_REVALIDATE_SECRET || '';
  const bypassToken = import.meta.env.ISR_BYPASS_TOKEN || '';

  if (!secret || !secretsEqual(bearerToken(request), secret)) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  if (!bypassToken) {
    return new Response(JSON.stringify({ error: 'ISR_BYPASS_TOKEN is not configured' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const origin = new URL(request.url).origin;
  let payload: RevalidateWebhookPayload | null = null;
  try {
    payload = (await request.json()) as RevalidateWebhookPayload;
  } catch {
    // Empty or non-JSON body — fall back to revalidating all public paths.
  }

  const targeted = resolveRevalidatePaths(payload);
  const paths = expandSlashVariants(targeted ?? (await getPublicContentPaths()));

  const results: Array<{ path: string; status: number; cache?: string | null; error?: string }> = [];
  for (let i = 0; i < paths.length; i += REVALIDATE_BATCH_SIZE) {
    const batch = paths.slice(i, i + REVALIDATE_BATCH_SIZE);
    const batchResults = await Promise.all(
      batch.map(async (path) => {
        try {
          return await revalidatePath(origin, path, bypassToken);
        } catch (error) {
          return {
            path,
            status: 0,
            error: error instanceof Error ? error.message : 'revalidate failed',
          };
        }
      })
    );
    results.push(...batchResults);
  }

  const failed = results.filter((r) => r.status === 0 || r.status >= 400).length;

  return new Response(
    JSON.stringify({
      revalidated: results.length,
      failed,
      results,
    }),
    {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }
  );
};
