// Example 01 — prove text on Liquid-Glass-style panels stays legible over ANY camera image.
// Glass is translucent, so the backdrop behind text is the live camera (anything from black to white).
// We composite: camera pixel (worst cases black & white) → glass fill (alpha) → text (alpha), then compute the
// WCAG 2.x contrast ratio. Blur only averages the camera pixels, so black/white bound every possible backdrop.
// Targets: body text ≥ 4.5:1 (WCAG 1.4.3); large text (≥18pt / 14pt bold) ≥ 3:1.
// Run: node knowledge/ui-designer-apple-liquid-glass/examples/01-contrast-on-glass.mjs
// Sources: https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html  (formula + luminance)
//          https://developer.apple.com/design/human-interface-guidelines/materials (legibility, dimming layer)
//          https://developer.apple.com/design/human-interface-guidelines/accessibility
import assert from 'node:assert/strict';

// The token values used in 02-tokens.css (keep in sync)
export const TOKENS = {
  // History (kept on purpose): glass alpha 0.72 + accent #0066CC / #64AAFF FAILED (2.8:1 over a black/white camera).
  // Fix: raise glass opacity to 0.82 (HIG: regular glass adjusts luminosity for legibility) and pick accents that pass.
  light: { glass: [255, 255, 255, 0.82], text1: [0, 0, 0, 0.88], text2: [0, 0, 0, 0.64], accent: [0, 88, 176, 1], onAccent: [255, 255, 255, 1] },   // accent #0058B0, text on it #FFFFFF
  dark:  { glass: [28, 28, 30, 0.82], text1: [255, 255, 255, 0.92], text2: [255, 255, 255, 0.75], accent: [140, 190, 255, 1], onAccent: [0, 26, 51, 1] }, // accent #8CBEFF, text on it #001A33
  // (found by looking at the dark screenshot: white on #8CBEFF is ~1.9:1 — filled buttons need their own text color)
};
const over = ([r, g, b, a], [R, G, B]) => [r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a)];   // alpha compositing
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const L = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
export const contrast = (a, b) => { const [hi, lo] = [L(a), L(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

const rows = [];
for (const [mode, t] of Object.entries(TOKENS)) {
  for (const [camName, cam] of [['black camera', [0, 0, 0]], ['white camera', [255, 255, 255]], ['mid-gray camera', [128, 128, 128]]]) {
    const panel = over(t.glass, cam);
    for (const [role, color, min] of [['text1', t.text1, 4.5], ['text2', t.text2, 4.5], ['accent', t.accent, 4.5]]) {
      const ratio = contrast(over(color, panel), panel);
      rows.push({ mode, backdrop: camName, role, ratio: +ratio.toFixed(2), min, ok: ratio >= min });
    }
  }
}
console.table(rows);
for (const [mode, t] of Object.entries(TOKENS)) {           // filled buttons: label on opaque accent
  const ratio = contrast(t.onAccent, t.accent.slice(0, 3));
  rows.push({ mode, backdrop: 'accent fill', role: 'onAccent', ratio: +ratio.toFixed(2), min: 4.5, ok: ratio >= 4.5 });
}
console.table(rows.slice(-2));
const failures = rows.filter(r => !r.ok);
assert.equal(failures.length, 0, `contrast failures: ${JSON.stringify(failures)}`);

// Sanity checks of the formula against known WCAG values
assert.equal(+contrast([0, 0, 0], [255, 255, 255]).toFixed(1), 21.0);
assert.equal(+contrast([118, 118, 118], [255, 255, 255]).toFixed(2), 4.54);   // #767676 on white ≈ 4.54:1
console.log('PASS 01-contrast-on-glass: every text role ≥ 4.5:1 over black, white and gray camera backdrops in light and dark');
