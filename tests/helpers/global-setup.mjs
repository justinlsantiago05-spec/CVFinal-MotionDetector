// Generates tests/fixtures/motion.y4m when it is missing or has the wrong size (it is not committed).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeFixtures } from '../fixtures/make-fixtures.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url));
export const Y4M = path.join(HERE, '../fixtures/motion.y4m');
const EXPECTED = 48 + 144 * (6 + 320 * 240 * 3 / 2);   // header (48 bytes) + 144 frames of "FRAME\n" + I420

export default async function globalSetup() {
  const ok = fs.existsSync(Y4M) && Math.abs(fs.statSync(Y4M).size - EXPECTED) < 64;
  if (!ok) await makeFixtures({ y4mOnly: true });
  if (!fs.existsSync(Y4M)) throw new Error('motion.y4m was not generated');
}
