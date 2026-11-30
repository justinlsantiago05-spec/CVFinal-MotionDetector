// Example 01 — A WebAssembly module from raw bytes: Module, Instance, exports, Memory, grow() detaching.
// Run: node knowledge/webassembly-expert/examples/01-module-memory.mjs
// It also (re)writes add.wasm next to this file, used by example 02.
// Sources: https://developer.mozilla.org/en-US/docs/WebAssembly/Guides/Using_the_JavaScript_API
//          https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/Memory
//          https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/Module
//          https://webassembly.github.io/spec/core/binary/index.html  (binary format)
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// (module
//   (memory (export "memory") 1 2)                     ;; 1 page initial, 2 pages max (64 KiB pages)
//   (func (export "add") (param i32 i32) (result i32) local.get 0 local.get 1 i32.add))
const bytes = new Uint8Array([
  0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,             // magic "\0asm", version 1
  0x01, 0x07, 0x01, 0x60, 0x02, 0x7f, 0x7f, 0x01, 0x7f,       // type section: (i32,i32)->i32
  0x03, 0x02, 0x01, 0x00,                                     // function section: func 0 uses type 0
  0x05, 0x04, 0x01, 0x01, 0x01, 0x02,                         // memory section: limits min=1 max=2
  0x07, 0x10, 0x02,                                           // export section: 2 exports
  0x03, 0x61, 0x64, 0x64, 0x00, 0x00,                         //   "add"    func   0
  0x06, 0x6d, 0x65, 0x6d, 0x6f, 0x72, 0x79, 0x02, 0x00,       //   "memory" memory 0
  0x0a, 0x09, 0x01, 0x07, 0x00, 0x20, 0x00, 0x20, 0x01, 0x6a, 0x0b, // code: local.get 0, local.get 1, i32.add, end
]);
writeFileSync(fileURLToPath(new URL('./add.wasm', import.meta.url)), bytes);

assert.ok(WebAssembly.validate(bytes), 'bytes are a valid module');

// Module = compiled, stateless code (shareable with workers via postMessage); Instance = Module + state.
const module = await WebAssembly.compile(bytes);
console.log('exports:', JSON.stringify(WebAssembly.Module.exports(module)));
const instance = await WebAssembly.instantiate(module, {});
const { add, memory } = instance.exports;

assert.equal(add(2, 3), 5);
assert.equal(add(0x7fffffff, 1), -0x80000000, 'i32 arithmetic wraps');

// Linear memory is an ArrayBuffer measured in 64 KiB pages.
assert.equal(memory.buffer.byteLength, 65536);
const view = new DataView(memory.buffer);
view.setUint32(0, 42, true);
const oldBuffer = memory.buffer;

memory.grow(1);                                                   // returns previous size in pages
assert.equal(oldBuffer.byteLength, 0, 'grow() DETACHES the old ArrayBuffer');
assert.equal(memory.buffer.byteLength, 131072);
assert.equal(new DataView(memory.buffer).getUint32(0, true), 42, 'data survives; re-read memory.buffer after grow');

assert.throws(() => memory.grow(1), RangeError, 'cannot grow past maximum');

console.log('PASS 01-module-memory: add(2,3)=5, grow detached old buffer, RangeError past max');
// Lesson for OpenCV.js: Emscripten heap views (HEAPU8 …) and cv.Mat.data views can be invalidated when the
// heap grows (ALLOW_MEMORY_GROWTH=1). Never cache mat.data across calls that may allocate; re-read it.
