import rss from '@astrojs/rss';
import { getCollection } from 'astro:content';
import type { APIContext } from 'astro';

export async function GET(context: APIContext) {
  const posts = (await getCollection('blog', ({ data }) => !data.draft))
    .sort((a, b) => b.data.pubDate.getTime() - a.data.pubDate.getTime());

  return rss({
    title: 'BurnSub Blog',
    description: 'Notes from building a browser-local subtitle tool. Maker stories, technical deep-dives, and what works for indie video tools.',
    site: context.site ?? 'https://burnsub.com',
    items: posts.map((post) => ({
      title: post.data.title,
      description: post.data.description,
      pubDate: post.data.pubDate,
      link: `/blog/${post.slug}/`,
      author: post.data.author,
      categories: post.data.tags
    })),
    customData: `
      <language>en-us</language>
      <copyright>© ${new Date().getFullYear()} BurnSub. Built by Atilla Kürük.</copyright>
      <managingEditor>hello@burnsub.com (Atilla Kürük)</managingEditor>
      <webMaster>hello@burnsub.com (Atilla Kürük)</webMaster>
      <category>Technology</category>
      <category>Video Tools</category>
      <category>Browser APIs</category>
    `.trim()
  });
}
