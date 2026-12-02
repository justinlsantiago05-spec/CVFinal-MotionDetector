// Allowed: same-origin importScripts and the pinned CDN fallback (decision B).
try { importScripts('/vendor/opencv-4.12.0/opencv.js'); }
catch (e) { importScripts('https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.12.0-release.1/dist/opencv.js'); }
