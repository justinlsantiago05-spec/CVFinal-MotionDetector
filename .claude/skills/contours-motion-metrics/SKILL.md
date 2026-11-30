---
name: contours-motion-metrics
description: "Turn the clean binary mask into bounding boxes and a motion size: findContours (RETR_EXTERNAL), contourArea filtering, boundingRect, countNonZero motion %, N-frame debounce. Use when computing boxes, deciding what counts as 'motion', or scaling boxes for display."
---

# Contour analysis and motion metrics

**Roster group:** 3.2 Computer vision and WebAssembly · **★ Lead:** `opencv-js-expert` · **Shared with:** `camera-media-expert`, `ux-designer-apple-hig`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Code pattern (memory-safe)
```js
cv.findContours(mask, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
for (let i = 0; i < contours.size(); i++) {
  const c = contours.get(i);                 // NEW Mat each time → delete
  try {
    const a = cv.contourArea(c);
    if (a < minAreaPx) continue;
    areaSum += a; boxes.push(cv.boundingRect(c));   // {x, y, width, height}
  } finally { c.delete(); }
}
const motionPct = cv.countNonZero(mask) / (W * H) * 100;
```
- `findContours` wants an 8-bit binary image with white objects on black. Since OpenCV 3.2 it doesn't modify the source.

## Event logic (the definition of "motion")
- **Motion frame** = at least one box survived the min-size filter **and** `motionPct ≥ triggerPct` (default 1 %).
- **Motion event** = motion frames for **≥ 3 consecutive frames**, and the cooldown has elapsed (cooldown is enforced by `db.js`, see `retention-storage-policy`).

## Display (camera-media-expert)
- Boxes are in processing coordinates (`w×h` in the result). Scale with `sx = video.videoWidth / w`, `sy = video.videoHeight / h`.

## UX (Wren)
- Show live motion % and a clear "Motion" state only after the debounce passes, so a single flicker never alarms the user.
