import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const inputDir = process.env.MAKEFUN_INPUT_DIR || "/input";
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
const inputName = readdirSync(inputDir).find((name) => name.endsWith(".in"));
const input = readFileSync(`${inputDir}/${inputName}`);
const outputName = inputName.replace(/\.in$/, ".out");

// Keep one copy of every distinct line: the copy at its last occurrence,
// in the order of those last occurrences. Walk the file backwards line by
// line; the first time a line is met from the end is its last occurrence,
// so keep it then and drop every earlier copy. Lines are compared by all
// their bytes in an open-addressing table over byte ranges of the input
// (no decoding, so a byte-order mark and every other byte stay exact),
// and kept lines are written into the output buffer from its end, which
// puts them back in forward order. A line ends at LF and nowhere else.
// Size the table from the input length up front so most runs never grow:
// at least 2^15 slots, doubling toward input.length / 4 but capped at
// 2^21 slots; grow() below still doubles it whenever the load factor
// passes 70%, which keeps probe chains short in the hot loop.
const MIN_TABLE_CAPACITY = 1 << 15;
const MAX_TABLE_CAPACITY = 1 << 21;
let capacity = MIN_TABLE_CAPACITY;
while (capacity < input.length / 4 && capacity < MAX_TABLE_CAPACITY) {
  capacity <<= 1;
}
let starts = new Int32Array(capacity).fill(-1);
let ends = new Int32Array(capacity);
let hashes = new Uint32Array(capacity);
let used = 0;

function grow() {
  const oldStarts = starts;
  const oldEnds = ends;
  const oldHashes = hashes;
  capacity <<= 1;
  starts = new Int32Array(capacity).fill(-1);
  ends = new Int32Array(capacity);
  hashes = new Uint32Array(capacity);
  const mask = capacity - 1;
  for (let i = 0; i < oldStarts.length; i++) {
    if (oldStarts[i] < 0) continue;
    let slot = oldHashes[i] & mask;
    while (starts[slot] >= 0) slot = (slot + 1) & mask;
    starts[slot] = oldStarts[i];
    ends[slot] = oldEnds[i];
    hashes[slot] = oldHashes[i];
  }
}

// Returns true when the line input[start..end) was not seen before.
function firstSeenFromEnd(start, end) {
  let hash = 2166136261 ^ (end - start);
  for (let i = start; i < end; i++) {
    hash = Math.imul(hash ^ input[i], 16777619);
  }
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0x5bd1e995);
  hash ^= hash >>> 15;
  hash >>>= 0;

  if ((used + 1) * 10 > capacity * 7) grow();
  const mask = capacity - 1;
  let slot = hash & mask;
  while (starts[slot] >= 0) {
    if (hashes[slot] === hash && ends[slot] - starts[slot] === end - start) {
      let same = true;
      for (let i = 0; i < end - start; i++) {
        if (input[starts[slot] + i] !== input[start + i]) {
          same = false;
          break;
        }
      }
      if (same) return false;
    }
    slot = (slot + 1) & mask;
  }
  starts[slot] = start;
  ends[slot] = end;
  hashes[slot] = hash;
  used++;
  return true;
}

const output = Buffer.allocUnsafe(input.length);
let cursor = input.length;
let lineEnd = input.length - 1; // index of the final LF
while (lineEnd >= 0) {
  const start = input.lastIndexOf(10, lineEnd - 1) + 1;
  if (firstSeenFromEnd(start, lineEnd)) {
    cursor -= lineEnd - start + 1;
    input.copy(output, cursor, start, lineEnd);
    output[cursor + lineEnd - start] = 10;
  }
  lineEnd = start - 1;
}

writeFileSync(`${outputDir}/${outputName}`, output.subarray(cursor));
