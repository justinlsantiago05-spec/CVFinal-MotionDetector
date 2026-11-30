// Leaky fixture: every line below violates the privacy promise and must be reported.
navigator.sendBeacon('https://stats.example.com/b', JSON.stringify({ motion: 4.2 }));
fetch('https://api.example.com/upload', { method: 'POST', body: snapshotBlob });
const ws = new WebSocket('wss://live.example.com/stream');
const pc = new RTCPeerConnection();
const s = document.createElement('script'); s.src = 'https://cdn.example.com/analytics.js';
