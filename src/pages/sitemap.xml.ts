import type { APIRoute } from 'astro';

const SITE = 'https://burnsub.com';

export const GET: APIRoute = () => {
  const today = new Date().toISOString().split('T')[0];
  const urls = [
    { loc: `${SITE}/`,                    priority: '1.0',  changefreq: 'weekly' },
    { loc: `${SITE}/styles`,              priority: '0.9',  changefreq: 'weekly' },
    { loc: `${SITE}/showcase`,            priority: '0.7',  changefreq: 'weekly' },
    { loc: `${SITE}/trends`,              priority: '0.6',  changefreq: 'weekly' },
    { loc: `${SITE}/no-watermark`,        priority: '0.95', changefreq: 'monthly' },
    { loc: `${SITE}/no-upload`,           priority: '0.95', changefreq: 'monthly' },
    { loc: `${SITE}/no-signup`,           priority: '0.9',  changefreq: 'monthly' },
    { loc: `${SITE}/no-50mb-limit`,       priority: '0.9',  changefreq: 'monthly' },
    { loc: `${SITE}/4k-supported`,        priority: '0.85', changefreq: 'monthly' },
    { loc: `${SITE}/about`,               priority: '0.6',  changefreq: 'monthly' },
    { loc: `${SITE}/privacy`,             priority: '0.4',  changefreq: 'yearly' },
    { loc: `${SITE}/faq`,                 priority: '0.85', changefreq: 'monthly' }
  ];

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
