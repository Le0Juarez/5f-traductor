// BurnSub — Style preview helpers
// Convert SubtitleStyle → CSS for live HTML preview (Canvas2D rendering will mirror this in Phase 0).

import type { SubtitleStyle } from './styleSerializer';

/** Build inline-style CSS that visually represents a SubtitleStyle on an HTML <span>. */
export function styleToCss(style: SubtitleStyle, videoHeightPx = 360): string {
  const fontSize = Math.round(style.size * videoHeightPx);
  const tracking = (style.tracking ?? 0) * fontSize;
  const leading = style.leading ?? 1.2;

  // Stroke via text-shadow stack (8 directions for clean outline)
  let textShadow = '';
  if (style.stroke && style.strokeWidth) {
    const sw = style.strokeWidth * fontSize;
    const offsets = [
      [-sw, -sw], [0, -sw], [sw, -sw],
      [-sw, 0],             [sw, 0],
      [-sw, sw],  [0, sw],  [sw, sw]
    ];
    textShadow = offsets.map(([x, y]) => `${x}px ${y}px 0 ${style.stroke}`).join(', ');
  }
  if (style.shadow === 'soft') {
    textShadow = (textShadow ? textShadow + ', ' : '') + '0 4px 18px rgba(0,0,0,0.55)';
  } else if (style.shadow === 'hard') {
    textShadow = (textShadow ? textShadow + ', ' : '') + `${fontSize * 0.04}px ${fontSize * 0.04}px 0 rgba(0,0,0,0.85)`;
  }

  // Background pill
  let background = '';
  let padding = '0';
  let borderRadius = '0';
  if (style.bg && (style.bgOpacity ?? 0) > 0) {
    const bgHex = style.bg.replace('#', '');
    const r = parseInt(bgHex.slice(0, 2), 16);
    const g = parseInt(bgHex.slice(2, 4), 16);
    const b = parseInt(bgHex.slice(4, 6), 16);
    background = `rgba(${r}, ${g}, ${b}, ${style.bgOpacity})`;
    padding = `${(style.bgPadY ?? 0.3) * fontSize}px ${(style.bgPadX ?? 0.6) * fontSize}px`;
    borderRadius = `${(style.bgRadius ?? 0.3) * fontSize}px`;
  }

  return [
    `font-family: '${style.font}', system-ui, sans-serif`,
    `font-weight: ${style.weight}`,
    `font-style: ${style.italic ? 'italic' : 'normal'}`,
    `font-size: ${fontSize}px`,
    `letter-spacing: ${tracking}px`,
    `line-height: ${leading}`,
    `color: ${style.color}`,
    `text-align: ${style.align}`,
    `text-transform: ${style.uppercase ? 'uppercase' : 'none'}`,
    textShadow ? `text-shadow: ${textShadow}` : '',
    background ? `background: ${background}` : '',
    padding !== '0' ? `padding: ${padding}` : '',
    borderRadius !== '0' ? `border-radius: ${borderRadius}` : '',
    'display: inline-block',
    'max-width: 90%',
    'word-wrap: break-word'
  ].filter(Boolean).join('; ');
}

/** Get container alignment styles based on position + offsetY. */
export function positionToCss(style: SubtitleStyle): string {
  const offsetPct = style.offsetY * 100;
  const justify = style.align === 'left' ? 'flex-start' : style.align === 'right' ? 'flex-end' : 'center';
  let alignItems = 'flex-end';
  let paddingY = `padding-bottom: ${offsetPct}%`;
  if (style.position === 'top') {
    alignItems = 'flex-start';
    paddingY = `padding-top: ${offsetPct}%`;
  } else if (style.position === 'center') {
    alignItems = 'center';
    paddingY = '';
  }
  return [
    'display: flex',
    'width: 100%',
    'height: 100%',
    `align-items: ${alignItems}`,
    `justify-content: ${justify}`,
    paddingY,
    'pointer-events: none'
  ].filter(Boolean).join('; ');
}
