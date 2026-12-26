// Oarlock Grotto Beacon — final guard for the Boost-X entry list.
//
// POSTS.json carries four quote posts from one public account. Every
// quote answers a different @makefunai pool post, and the entrant
// liked each answered post before this list was handed in. This
// program cannot reach X, so it proves what the addresses alone can
// prove, then writes the list in ascending id order for the grader.
// A bad list stops the run loudly instead of shrinking silently.
//
// Local run:
//   mkdir -p out && MAKEFUN_BOT_DIR=. MAKEFUN_OUTPUT_DIR=out node main.ts
// Node 22, standard library only, no network access.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

type Entry = {
  handle: string;
  id: bigint;
  address: string;
};

const inputDir = process.env.MAKEFUN_BOT_DIR || "/bot";
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

// Canonical x.com addresses only. BigInt keeps every digit of a long
// post id exact, so ordering and comparisons never lose precision.
const pattern = /^https:\/\/x\.com\/([A-Za-z0-9_]{1,15})\/status\/([0-9]{10,})$/;

// The pool opens at this @makefunai post. A quote answering the pool
// is necessarily newer than the floor post itself.
const poolFloor = 2134386836470653401n;

function reject(why: string): never {
  process.stderr.write(`invalid POSTS.json: ${why}\n`);
  process.exit(1);
}

function loadPostList(): unknown[] {
  let document: unknown;
  try {
    document = JSON.parse(readFileSync(join(inputDir, "POSTS.json"), "utf8"));
  } catch (error) {
    reject(error instanceof Error ? error.message : "unreadable file");
  }
  const list = (document as { posts?: unknown } | null)?.posts;
  if (!Array.isArray(list)) reject("posts must be a list of addresses");
  if (list.length !== 4) reject("this round hands in exactly four posts");
  return list;
}

function parseEntry(item: unknown): Entry {
  if (typeof item !== "string") reject(`bad address: ${String(item)}`);
  const address = item.trim();
  const found = pattern.exec(address);
  if (!found) reject(`bad address: ${address}`);
  return { handle: found[1].toLowerCase(), id: BigInt(found[2]), address };
}

const entries = loadPostList().map(parseEntry);

// One entrant account for the whole list, and never the house
// account whose posts make up the pool being answered.
const owners = new Set(entries.map((entry) => entry.handle));
if (owners.size !== 1) reject("every post must belong to the same account");
if (owners.has("makefunai")) reject("the house account cannot enter its own pool");

// Distinct posts, each named once, all from the pool era. Recycled
// or repeated addresses are refused here, not left to the grader.
if (new Set(entries.map((entry) => entry.id)).size !== entries.length) {
  reject("post ids must all differ");
}
if (new Set(entries.map((entry) => entry.address)).size !== entries.length) {
  reject("post addresses must all differ");
}
if (entries.some((entry) => entry.id <= poolFloor)) {
  reject("every post must be newer than the pool floor post");
}

// Ascending id order is chronological order, which is how the
// grader reads the entry back. The sort is stable and total because
// every id was just proven distinct.
entries.sort((left, right) => (left.id < right.id ? -1 : 1));

mkdirSync(outputDir, { recursive: true });
writeFileSync(
  join(outputDir, "POSTS.json"),
  JSON.stringify({ posts: entries.map((entry) => entry.address) }, null, 2) + "\n",
);
console.log(`wrote ${entries.length} post(s) for @${entries[0].handle}`);
