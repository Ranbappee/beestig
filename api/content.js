import { listPartners, partnerLogo, programDays } from './_lib/content.js';
import { publicPleinActivities } from './_lib/forms.js';
import { json } from './_lib/http.js';
import { listPosts } from './_lib/newsletter.js';
import { publicShifts } from './_lib/shifts.js';

const CDN = { 'cache-control': 'public, max-age=0, must-revalidate', 'vercel-cdn-cache-control': 'max-age=30, stale-while-revalidate=60' };

/**
 * GET /api/content?type=program|posts|partners|shifts|plein (of meerdere: type=program,posts)
 * GET /api/content?logo=<id>  → het logo van een partner
 */
export async function GET(req) {
  const params = new URL(req.url).searchParams;

  if (params.has('logo')) {
    const logo = await partnerLogo(params.get('logo'));
    if (!logo) return new Response('Niet gevonden', { status: 404 });
    return new Response(logo.bytes, {
      headers: {
        'content-type': logo.type,
        'cache-control': 'public, max-age=31536000, immutable',
        'content-security-policy': "default-src 'none'",
        'x-content-type-options': 'nosniff',
      },
    });
  }

  const types = (params.get('type') ?? 'program').split(',');
  const loaders = {
    program: programDays,
    posts: async () => (await listPosts({ publishedOnly: true })).map(({ sentCount, sentAt, ...post }) => post),
    partners: () => listPartners({ activeOnly: true }),
    shifts: publicShifts,
    plein: publicPleinActivities,
  };
  const out = {};
  for (const type of types) {
    if (!loaders[type]) return json({ error: `Onbekend type: ${type}` }, 400);
    out[type] = await loaders[type]();
  }
  return json(out, 200, CDN);
}
