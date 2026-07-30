import { defineCollection, z } from 'astro:content';

const styles = defineCollection({
  type: 'data',
  schema: z.object({
    slug: z.string(),
    name: z.string(),
    description: z.string(),
    tags: z.array(z.string()),
    platforms: z.array(z.string()),
    creator: z.string(),
    sample: z.string(),
    style: z.object({
      preset: z.string(),
      name: z.string(),
      font: z.string(),
      weight: z.number(),
      italic: z.boolean().optional().default(false),
      size: z.number(),
      tracking: z.number().optional().default(0),
      leading: z.number().optional().default(1.2),
      color: z.string(),
      stroke: z.string().optional().default(''),
      strokeWidth: z.number().optional().default(0),
      bg: z.string().optional().default(''),
      bgOpacity: z.number().optional().default(0),
      bgRadius: z.number().optional().default(0.3),
      bgPadX: z.number().optional().default(0.6),
      bgPadY: z.number().optional().default(0.3),
      position: z.enum(['top', 'center', 'bottom']),
      offsetY: z.number(),
      align: z.enum(['left', 'center', 'right']),
      animation: z.enum(['none', 'fade', 'pop', 'bounce', 'typewriter', 'wipe', 'karaoke']).optional().default('fade'),
      highlightColor: z.string().optional(),
      shadow: z.enum(['soft', 'hard', 'none']).optional().default('soft'),
      uppercase: z.boolean().optional().default(false),
      maxLineChars: z.number().optional().default(32)
    })
  })
});

const blog = defineCollection({
  type: 'content',
  schema: z.object({
    title: z.string(),
    /** Shorter title for the <title> tag — the display title plus the auto " — BurnSub"
     *  suffix truncates in SERPs for the longer posts. */
    seoTitle: z.string().optional(),
    description: z.string(),
    pubDate: z.date(),
    updatedDate: z.date().optional(),
    author: z.string().default('Atilla Kürük'),
    category: z.enum(['maker-story', 'tutorial', 'deep-dive', 'analysis', 'comparison']),
    tags: z.array(z.string()).default([]),
    cover: z.string().optional(),
    readingTime: z.number().describe('Reading time in minutes'),
    draft: z.boolean().default(false)
  })
});

export const collections = { styles, blog };
