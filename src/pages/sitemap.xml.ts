import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { PLATFORMS, LANGUAGES } from '../lib/platforms';
import { COMPETITORS } from '../lib/competitors';
import { FORMATS } from '../lib/formats';

const SITE = 'https://burnsub.com';

export const GET: APIRoute = async () => {
  const today = new Date().toISOString().split('T')[0];
  const styles = await getCollection('styles');
  const blogPosts = await getCollection('blog', ({ data }) => !data.draft);

  // Astro's static build emits directory-style URLs, so the canonical form always ends
  // in a slash. Listing the slashless form makes every entry a 308 redirect for crawlers
  // and produces duplicate URLs in Search Console — always keep the trailing slash here.
  // /embed is deliberately absent: it carries a noindex meta tag (it is an iframe target),
  // and a noindex page in the sitemap is what triggers GSC's "Excluded by noindex tag".
  const staticUrls = [
    { loc: `${SITE}/`,                    priority: '1.0',  changefreq: 'weekly' },
    { loc: `${SITE}/styles/`,             priority: '0.9',  changefreq: 'weekly' },
    { loc: `${SITE}/captions/`,           priority: '0.85', changefreq: 'weekly' },
    { loc: `${SITE}/showcase/`,           priority: '0.75', changefreq: 'daily' },
    { loc: `${SITE}/trends/`,             priority: '0.6',  changefreq: 'weekly' },
    { loc: `${SITE}/extension/`,          priority: '0.85', changefreq: 'monthly' },
    { loc: `${SITE}/no-watermark/`,       priority: '0.95', changefreq: 'monthly' },
    { loc: `${SITE}/no-upload/`,          priority: '0.95', changefreq: 'monthly' },
    { loc: `${SITE}/no-signup/`,          priority: '0.9',  changefreq: 'monthly' },
    { loc: `${SITE}/no-50mb-limit/`,      priority: '0.9',  changefreq: 'monthly' },
    { loc: `${SITE}/4k-supported/`,       priority: '0.85', changefreq: 'monthly' },
    { loc: `${SITE}/about/`,              priority: '0.6',  changefreq: 'monthly' },
    { loc: `${SITE}/privacy/`,            priority: '0.4',  changefreq: 'yearly' },
    { loc: `${SITE}/terms/`,              priority: '0.4',  changefreq: 'yearly' },
    { loc: `${SITE}/faq/`,                priority: '0.85', changefreq: 'monthly' },
    { loc: `${SITE}/formats/`,            priority: '0.9',  changefreq: 'monthly' },
    { loc: `${SITE}/blog/`,               priority: '0.85', changefreq: 'weekly' }
  ];

  // Blog post URLs
  const blogUrls = blogPosts.map(p => ({
    loc: `${SITE}/blog/${p.slug}/`,
    priority: '0.8',
    changefreq: 'monthly'
  }));

  const compareUrls = COMPETITORS.map(c => ({
    loc: `${SITE}/compare/${c.slug}/`,
    priority: '0.85',
    changefreq: 'monthly'
  }));

  // Format-specific landing pages (5 URLs — burn-srt-to-mp4, hardcode-subtitles-mp4, etc.)
  const formatUrls = FORMATS.map(f => ({
    loc: `${SITE}/formats/${f.slug}/`,
    priority: '0.85',
    changefreq: 'monthly'
  }));

  // Style detail pages (~30 URLs)
  const styleUrls = styles.map(s => ({
    loc: `${SITE}/styles/${s.data.slug}/`,
    priority: '0.75',
    changefreq: 'monthly'
  }));

  // Platform × language matrix (7 × 20 = 140 URLs)
  const captionUrls: Array<{ loc: string; priority: string; changefreq: string }> = [];
  for (const p of PLATFORMS) {
    for (const l of LANGUAGES) {
      captionUrls.push({
        loc: `${SITE}/captions/${p.slug}/${l.slug}/`,
        priority: '0.65',
        changefreq: 'monthly'
      });
    }
  }

  const urls = [...staticUrls, ...compareUrls, ...formatUrls, ...blogUrls, ...styleUrls, ...captionUrls];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`).join('\n')}
</urlset>`;

  return new Response(xml, { headers: { 'Content-Type': 'application/xml' } });
};
