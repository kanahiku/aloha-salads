import { createClient } from '@sanity/client';

import { alohaSanityProjectId } from './lib/sanity-project';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

type CateringImageSlot = {
  field: 'menuImage' | 'corporateImage' | 'officeLunchImage' | 'meetingsImage' | 'eventsImage' | 'largeGroupsImage';
  filePath: string;
  alt: string;
};

type SanityImageAsset = {
  _id: string;
};

const commit = process.argv.includes('--commit');
const projectId = alohaSanityProjectId(process.env.SANITY_PROJECT_ID);
const dataset = process.env.SANITY_DATASET ?? 'production';
const token = process.env.SANITY_WRITE_TOKEN || process.env.SANITY_API_TOKEN;
const cateringDocumentId = 'singleton-catering';

const corporateCateringPath = fileURLToPath(
  new URL('../site-images/catering/corporate/corporate catering.webp', import.meta.url)
);

const slots: CateringImageSlot[] = [
  {
    field: 'menuImage',
    filePath: corporateCateringPath,
    alt: 'Fresh catering salad trays from Aloha Salads',
  },
  {
    field: 'corporateImage',
    filePath: corporateCateringPath,
    alt: 'Fresh salad bowls prepared for corporate catering',
  },
  {
    field: 'officeLunchImage',
    filePath: fileURLToPath(new URL('../site-images/catering/office lunch/unnamed.webp', import.meta.url)),
    alt: 'Fresh office lunch salad bowls from Aloha Salads',
  },
  {
    field: 'meetingsImage',
    filePath: fileURLToPath(
      new URL('../site-images/catering/meeting/Screenshot_20260930-171037~2.jpg', import.meta.url)
    ),
    alt: 'Individual salad bowls prepared for meeting catering',
  },
  {
    field: 'eventsImage',
    filePath: fileURLToPath(new URL('../site-images/catering/event/IMG_4678.JPG', import.meta.url)),
    alt: 'Aloha Salads event catering booth',
  },
  {
    field: 'largeGroupsImage',
    filePath: fileURLToPath(
      new URL('../site-images/catering/large group catering/Screenshot_20260930-171046~2.jpg', import.meta.url)
    ),
    alt: 'Wrap platter and salad tray for large group catering',
  },
];

const client = createClient({
  projectId,
  dataset,
  apiVersion: '2026-09-15',
  useCdn: false,
  ...(token ? { token } : {}),
});

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function optimizeImage(filePath: string): Promise<Buffer> {
  return sharp(filePath)
    .rotate()
    .resize({ width: 1920, height: 1600, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 84, mozjpeg: true })
    .toBuffer();
}

async function uploadSlot(slot: CateringImageSlot) {
  const buffer = await optimizeImage(slot.filePath);
  const asset = (await client.assets.upload('image', buffer, {
    filename: `${slot.field}-${slugify(path.basename(slot.filePath, path.extname(slot.filePath)))}.jpg`,
    contentType: 'image/jpeg',
  })) as SanityImageAsset;

  return {
    field: slot.field,
    value: {
      _type: 'image',
      asset: { _type: 'reference', _ref: asset._id },
      alt: slot.alt,
    },
  };
}

async function main() {
  console.log(commit ? 'Importing catering images with --commit.' : 'Running catering image import dry-run.');
  console.log('Images:');
  slots.forEach((slot) => console.log(`- ${slot.field}: ${slot.filePath}`));
  console.log(`Sanity: ${projectId}/${dataset}`);

  const missing: CateringImageSlot[] = [];
  for (const slot of slots) {
    try {
      await fs.access(slot.filePath);
    } catch {
      missing.push(slot);
    }
  }

  if (missing.length) {
    console.log('\nMissing catering images:');
    missing.forEach((slot) => console.log(`- ${slot.filePath}`));
    throw new Error('Catering image import has missing files.');
  }

  slots.forEach((slot) => console.log(`Ready: ${slot.field} <- ${path.basename(slot.filePath)}`));

  if (!commit) {
    console.log('\nDry-run only. Re-run with --commit to upload and patch Sanity.');
    return;
  }

  if (!token) throw new Error('SANITY_WRITE_TOKEN or SANITY_API_TOKEN is required when running with --commit.');

  const uploadedSlots = await Promise.all(slots.map(uploadSlot));

  // The main page keeps `menuImage`; each sub-page is its own document with a `heroImage`.
  const SUBPAGE_SLUG: Record<string, string> = {
    corporateImage: 'corporate',
    officeLunchImage: 'office-lunches',
    meetingsImage: 'meetings',
    eventsImage: 'events',
    largeGroupsImage: 'large-groups',
  };

  const tx = client.transaction();
  for (const { field, value } of uploadedSlots) {
    const slug = SUBPAGE_SLUG[field];
    const id = slug ? `singleton-catering-${slug}` : cateringDocumentId;
    tx.createIfNotExists(slug ? { _id: id, _type: 'cateringSubpage', slug } : { _id: id, _type: 'cateringContent' });
    tx.patch(id, (patch) => patch.set({ [slug ? 'heroImage' : field]: value }));
  }
  await tx.commit({ autoGenerateArrayKeys: true });

  console.log(`\nDone. Uploaded and patched ${uploadedSlots.length} catering images.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
