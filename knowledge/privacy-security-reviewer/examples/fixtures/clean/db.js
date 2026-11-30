// Clean fixture: only same-origin, local-only operations.
export async function save(db, record) { const tx = db.transaction('events', 'readwrite'); tx.objectStore('events').add(record); }
// Mentioning fetch in a comment is fine: fetch('https://example.com') ← comments are ignored by the scanner.
