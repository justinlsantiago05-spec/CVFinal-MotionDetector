# Large files and caching on Netlify

**Source(s):**
- https://docs.netlify.com/build/configure-builds/troubleshooting-tips/
- https://answers.netlify.com/t/is-cache-control-public-max-age-0-must-revalidate-supposed-to-be-the-default/55403
- https://docs.netlify.com/build/caching/caching-overview/

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- Large files: "Files over 10 MB in size are not well-supported by our CDN… and may fail to upload to our system, causing your entire deploy to fail."
  - The full prebuilt opencv.js is about 10–11 MB (decision A), so **verify the first deploy**.
  - If it fails, report `BLOCKED`. The options (CDN-primary or a slim build) need the user's approval.
- Default caching for static files (community/staff answer): `cache-control: public, max-age=0, must-revalidate` with an ETag. Netlify invalidates its CDN on every deploy.
- **Project policy:**
  - App files keep the default.
  - The versioned `/vendor/opencv-X.Y.Z/` gets `public, max-age=31536000, immutable`.
  - Never overwrite a file under that path; add a new version folder.
- Netlify compresses responses itself (you cannot set `Content-Encoding`). The opencv.js transfer is about 3.5 MB gzipped (measured on 4.12).
