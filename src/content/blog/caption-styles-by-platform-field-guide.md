---
title: "Caption styles by platform: a field guide to picking the right preset"
seoTitle: 'Caption styles by platform — a field guide'
description: "Which caption style works on TikTok vs LinkedIn vs Reels — and why. A walkthrough of every BurnSub preset, when to use it, and what makes each one work."
pubDate: 2026-05-19
author: "Atilla Kürük"
category: "analysis"
tags:
  - "caption styles"
  - "tiktok captions"
  - "shorts captions"
  - "reels captions"
  - "video design"
readingTime: 12
draft: false
---

Picking a caption style is not a cosmetic decision. Captions are the part of a short-form video that the algorithm sees, that the muted-autoplay viewer sees, and that the accessibility-driven viewer relies on. Get the style wrong and your content underperforms — not because the content is bad, but because the captions are mismatched to the platform.

This is a field guide to the 30 caption presets that ship with [BurnSub](/), organized by platform. For each preset I explain *what it is*, *why it is shaped that way*, and *what kind of content it fits*. The presets are real configurations — JSON files in the [open style library](/styles/) — and you can preview every one of them.

This guide takes a position. The position is: **each platform has caption conventions, and those conventions exist for legible reasons**. Following the conventions is not creative cowardice. It is meeting the viewer where they are.

## How to use this guide

Each platform section below contains:

1. The platform's structural constraints (aspect ratio, duration, common viewing context)
2. The BurnSub presets that fit, with a one-line rationale
3. A note on what to avoid

If you do not see your specific use case, [the full preset library](/styles/) is browsable. Or pick the closest match and customize from there — the BurnSub style editor exposes every parameter (font, weight, color, stroke, animation, position).

## TikTok

**Structural facts:** 9:16 vertical, up to 10 minutes, viewed almost exclusively on phone in feed scroll. The platform overlays its own UI (username, likes, share, sounds) in the bottom-right. Caption safe area is roughly the upper 75% of the frame.

**Why this matters:** TikTok captions need to be readable at thumb-scroll speed on a 5–6-inch screen, often by a viewer in a noisy environment with sound off. High contrast and bold weight are not optional. Subtle, designer-style captions disappear in this context.

### Recommended BurnSub presets for TikTok

**`tiktok-neon-bottom`** — Yellow caption with thick black stroke, bottom-positioned, fade-in animation. This is the default look on a large fraction of viral TikToks. The yellow-on-black-stroke combination has the highest contrast against any video background, which is the reason it became a convention in the first place.

*Use it for:* general talking-head content, voiceover clips, captions that should not compete with the visuals for attention.

**`shorts-pop-stroke`** — White caption with red stroke and pop-in animation. The animation draws the eye to the new caption as it appears, which helps comprehension when the audio is muted.

*Use it for:* fast-paced content where each caption is short and the cadence matters (reaction clips, comedy beats, list videos).

**`karaoke-yellow-highlight`** — Word-by-word highlight as audio progresses, on a base of yellow text. Singalong style. Works because it gives the viewer a reading anchor that matches the audio rhythm.

*Use it for:* music content, lyric clips, content where the verbal rhythm is the point.

**`reaction-meme-bottom`** — Bold white text with hard drop shadow, bottom-positioned, impact-style font. Built for the "POV" / reaction caption genre where the caption is a punchline rather than a transcript.

*Use it for:* reaction videos, meme-format clips, POV captions.

### What to avoid on TikTok

Avoid: thin fonts, low-contrast color combinations (white on pastel, gray on gray), captions positioned in the bottom-right where the platform UI sits, captions sized for desktop preview.

## YouTube Shorts

**Structural facts:** 9:16 vertical, up to 60 seconds, watched on phones primarily but with notable desktop traffic. The YouTube Shorts player UI is similar to TikTok's but Shorts content tends to skew slightly more produced.

**Why this matters:** Shorts viewers expect a marginally higher production quality than TikTok. The same readability rules apply — high contrast, bold weight — but the design vocabulary leans more toward established YouTuber conventions.

### Recommended BurnSub presets for Shorts

**`mrbeast-yellow-bounce`** — Yellow Impact-style font with bounce animation. This is the look popularized by a small number of huge YouTube creators that has become a Shorts archetype. It works because Impact is the most legible bold font ever designed for screen use, and the bounce animation handles the muted-autoplay attention problem.

*Use it for:* high-energy content, list videos, challenge clips, anything where the caption is part of the entertainment.

**`hormozi-bold-white`** — White sans-serif bold with hard drop shadow, centered. The Alex Hormozi business-content aesthetic. Aggressive readability, no animation distraction, intentionally simple.

*Use it for:* educational content, finance / business clips, anything where the caption should communicate authority more than entertainment.

**`shorts-pop-stroke`** — (See TikTok section.) Works equally well on Shorts.

**`reaction-meme-bottom`** — (See TikTok section.) Works equally well on Shorts.

### What to avoid on Shorts

Avoid: caption styles that depend on heavy graphic effects (Twitch-stream-overlay, gaming-neon-purple) — they fit Twitch but read as visually busy on Shorts where the audience is more general.

## Instagram Reels

**Structural facts:** 9:16 vertical, up to 90 seconds, watched almost entirely on phone. The Reels audience skews more design-conscious than TikTok. Polished aesthetic is rewarded.

**Why this matters:** Reels punishes the same captions that work on TikTok if they read as "garish." A bold yellow MrBeast-style caption that performs on YouTube Shorts will get scrolled past on Reels. The audience's expectation is different.

### Recommended BurnSub presets for Reels

**`reels-minimal-center`** — Small white sans-serif with optional subtle pill background, centered, no animation distraction. The standard for design-driven content.

*Use it for:* fashion, lifestyle, travel, food, anything where the visual is the hero and the caption is the support.

**`beauty-soft-rose`** — Light serif font in soft rose color, centered. Tuned for beauty / wellness / aesthetic content where the caption should match the visual palette rather than contrast it.

*Use it for:* beauty content, skincare tutorials, soft-aesthetic lifestyle.

**`travel-vintage-cream`** — Serif font in cream color with a slight grain texture, centered. Vintage-magazine aesthetic.

*Use it for:* travel content, slow-cinema clips, content with an editorial feel.

**`corporate-clean-pill`** — Sans-serif on a clean rounded-rectangle pill background, bottom-centered. Professional but not corporate-stiff.

*Use it for:* small-business creators, course promotions, B2C content that needs to look polished without looking like an ad.

### What to avoid on Reels

Avoid: yellow / red / neon presets unless your brand explicitly leans that way. The Reels audience rewards design restraint.

## YouTube (long-form)

**Structural facts:** 16:9 horizontal (or 9:16 vertical for Shorts, see above), unlimited duration in practice, watched on a mix of phones, tablets, TVs, and desktops. Soft subtitle support is excellent.

**Why this matters:** Long-form YouTube is the platform where soft subtitles (SRT/VTT tracks) are usually the better choice — they support accessibility, search, and viewer-controlled toggle. Hardcoded captions on long-form YouTube usually appear as *emphasis* or *titles* on top of regular soft captions, not as the only caption source.

### Recommended BurnSub presets for YouTube long-form

**`cinema-letterbox`** — Centered serif text on a slim translucent letterbox bar at the bottom. Mimics the look of professional film subtitles.

*Use it for:* documentary-style content, interviews, anything that wants a cinematic register.

**`interview-clean-bottom`** — Plain sans-serif text on a small dark pill, bottom-centered. The look used by professional interview programs.

*Use it for:* interview clips, podcast clip exports, conversation content.

**`podcast-clean-bottom`** — Similar to interview-clean-bottom but with slightly larger text and tighter line-height. Tuned for the longer caption blocks typical in podcast clips where each caption may be 2–3 lines of dialogue.

*Use it for:* podcast clip excerpts, audio-first content being repackaged as video.

**`education-explainer-blue`** — Blue-tinted sans-serif on a clean background, centered. The look of educational explainer channels.

*Use it for:* tutorials, how-to content, educational explainers.

### What to avoid on long-form YouTube

Avoid: heavy animation, bounce, pop-in. They are fine in 30-second clips but become exhausting over 10+ minutes. The animation should serve attention; on long-form the animation often becomes noise.

## X / Twitter

**Structural facts:** 16:9 horizontal or 1:1 square most common, 9:16 vertical supported. Up to 2:20 standard, longer for premium accounts. Watched in feed, often autoplay-muted.

**Why this matters:** X videos compete with text in the feed. The caption is doing the heavy lifting to convince a scrolling viewer to stop. High contrast, blunt phrasing in the caption text (your choice, not BurnSub's), and an immediate visual hook are what works.

### Recommended BurnSub presets for X

**`interview-clean-bottom`** — (See YouTube section.) The default for any clip-of-a-conversation content on X.

**`meme-impact-classic`** — Impact font, all caps, hard black stroke, top-and-bottom positioned. The classic "I can has cheezburger" meme look, used unironically for meme-format clips on X.

*Use it for:* meme clips, comedy beats, ironic / absurdist content.

**`news-ticker-bottom`** — Dense sans-serif on a horizontal news-ticker bar, scrolling or static. Mimics breaking-news-bug aesthetic.

*Use it for:* news commentary, breaking-event clips, anything that wants to read as urgent.

**`crypto-matrix-green`** — Green monospace text in matrix-green-on-black, bottom-positioned. A niche-but-real style that works for finance / crypto / tech content where the audience explicitly wants that aesthetic.

*Use it for:* crypto / finance / hacker-culture content where the look is part of the message.

### What to avoid on X

Avoid: pastel colors, anything that reads as "design-school project" — the X audience rewards bluntness over polish.

## Twitch (clips)

**Structural facts:** 16:9 horizontal, up to 60 seconds for clips, viewed by an audience that is overwhelmingly gaming / streamer culture native.

**Why this matters:** Twitch clips have their own visual language — green-screened streamer cams, overlays, alerts. Captions need to fit that aesthetic, not fight it. Generic clean captions look out of place.

### Recommended BurnSub presets for Twitch

**`twitch-stream-overlay`** — Purple-and-white captions on a slim semi-transparent overlay, bottom-positioned. Tuned to fit Twitch's purple brand color and the overlay aesthetic streamers use.

*Use it for:* general streamer clips, IRL stream clips, anything Twitch-native.

**`gaming-neon-purple`** — Neon purple with magenta stroke, bold weight, bouncy animation. The streamer-overlay aesthetic taken to a stylized level.

*Use it for:* gaming highlight clips, hype moments, big-play montages.

**`sports-energy-blue`** — Bold blue with white stroke, energetic animation. Works for esports clips and competitive content.

*Use it for:* esports highlights, competitive plays, athletic content that needs an energy register.

### What to avoid on Twitch

Avoid: minimal / editorial presets (reels-minimal-center, beauty-soft-rose, travel-vintage-cream). They read as out of place on Twitch.

## LinkedIn

**Structural facts:** 16:9 horizontal or 1:1 square, up to 10 minutes, watched in a feed that is mostly text posts and business content. Captions are essential because much of the audience watches with sound off in office settings.

**Why this matters:** LinkedIn videos that look like TikTok videos underperform on LinkedIn. The audience expectation is "professional that I would not be embarrassed to be seen watching at work." Caption style needs to read as competent and brand-safe.

### Recommended BurnSub presets for LinkedIn

**`corporate-clean-pill`** — (See Reels section.) The default for LinkedIn-native content.

**`interview-clean-bottom`** — (See YouTube section.) Works for business interview / podcast clip content on LinkedIn.

**`realestate-clean-pill`** — Sans-serif on a dark navy pill background, bottom-centered. Tuned slightly toward real-estate / professional-services aesthetic but works for most B2B content.

*Use it for:* B2B content, real estate, professional services, anything where the audience is hiring decisions or vendor choices.

### What to avoid on LinkedIn

Avoid: any preset with "neon," "meme," "bounce," or "pop" in the name. They are designed for the opposite audience. The MrBeast yellow-bounce that wins on Shorts will actively hurt your LinkedIn engagement.

## Crossover and edge cases

Some content types do not map cleanly to one platform. A few patterns I see often:

**True-crime / commentary content.** Use `true-crime-typewriter` — typewriter font with character-by-character reveal animation. Works across YouTube, TikTok, and X because the genre conventions are stable across platforms.

**Kids / family content.** Use `kids-cartoon-pop` — rounded sans-serif in bright primary colors with pop animation. The look is platform-independent because the audience expectation is consistent.

**Horror / suspense.** Use `horror-blood-red` — high-contrast red on dark with a slight glitch animation. Works for niche horror content on any platform; over-the-top for general use.

**Anime / fan-sub.** Use `anime-katakana-vibe` — typewriter monospace with slight transparent background. The closest preset to traditional fansub aesthetic, with cleaner readability.

**Food content.** Use `food-warm-orange` — warm orange serif with cream background, centered. Tuned for recipe and food-tour content.

**Real estate / property tours.** Use `realestate-clean-pill` (LinkedIn section) or `luxury-gold-serif` — serif in gold tones, centered, for higher-end property content.

## A note on customization

The 30 presets are starting points, not the full design space. Every preset is a JSON config — you can open one in the BurnSub style editor, change the font weight, swap the color, adjust the position, and save the result as your own. Every customization produces a permalink, which is a shareable URL that opens the editor with your changes pre-loaded.

The point of the preset library is to give you a known-good starting point rather than a blank canvas. Most "what caption style should I use" questions have an existing answer that performs better than whatever you would invent in 30 seconds.

If your content genuinely does not fit any preset — niche category, specific brand requirements, deliberate aesthetic choice — customize. If your content fits one of the platform conventions above, use the existing convention. The convention exists because it works.

## TL;DR

If you do not want to read 12 minutes, here is the working version:

- **TikTok:** `tiktok-neon-bottom` for general use, `karaoke-yellow-highlight` for music
- **Shorts:** `mrbeast-yellow-bounce` for high-energy, `hormozi-bold-white` for educational
- **Reels:** `reels-minimal-center` for design-driven, `beauty-soft-rose` for aesthetic content
- **YouTube long-form:** `cinema-letterbox` for cinematic, `interview-clean-bottom` for interviews
- **X / Twitter:** `interview-clean-bottom` for general, `meme-impact-classic` for memes
- **Twitch:** `twitch-stream-overlay` for general clips, `gaming-neon-purple` for hype moments
- **LinkedIn:** `corporate-clean-pill` for general, `realestate-clean-pill` for B2B

Browse the [full preset library](/styles/) to see each one with a live preview, or [open BurnSub](/) and start with whichever preset above matches your platform.

---

*This guide reflects the BurnSub style library as of May 2026. New presets get added periodically; check the [styles page](/styles/) for the current full list.*
