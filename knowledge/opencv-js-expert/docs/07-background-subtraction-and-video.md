# Background subtraction (MOG2) and the video loop

**Source(s):**
- https://docs.opencv.org/4.13.0/de/df4/tutorial_js_bg_subtraction.html
- https://docs.opencv.org/4.13.0/dd/d00/tutorial_js_video_display.html

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

## BackgroundSubtractorMOG2
- It is a "Gaussian Mixture-based Background/Foreground Segmentation Algorithm" (Zivkovic 2004/2006). It selects the number of Gaussians per pixel, which gives "better adaptibility to varying scenes due illumination changes".
- `new cv.BackgroundSubtractorMOG2(history = 500, varThreshold = 16, detectShadows = true)`:
  - `varThreshold` is the threshold on the squared distance between a pixel and the model.
  - `detectShadows` marks shadows and "decreases the speed a bit".
- `apply(image, fgmask, learningRate = -1)`:
  - −1 picks the rate automatically, 0 never updates the model, 1 reinitializes it from the last frame.
  - The mask is 8-bit; shadows are gray (127).
- "The instance of cv.BackgroundSubtractorMOG2 should be deleted manually."
- The whitelist binds only the constructor and `apply`. There are **no setters**, so changing `varThreshold` means deleting the instance and constructing a new one.

## Video loop (Getting Started with Videos)
- Use `getUserMedia({video: true, audio: false})`, set `video.srcObject = stream`, then `video.play()`.
- Allocate `src = new cv.Mat(h, w, cv.CV_8UC4)` and `dst` **once**.
- Each tick: `drawImage` → `src.data.set(ctx.getImageData(...).data)` → process → `cv.imshow`.
- Schedule with `setTimeout(processVideo, 1000/FPS - elapsed)`.
- `cv.VideoCapture(video).read(src)` wraps the same thing, but it needs DOM, so it can't run in a worker.
- "Remember to delete src and dst after when stop."
