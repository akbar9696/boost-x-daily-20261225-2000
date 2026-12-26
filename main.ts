// Oarlock Grotto Beacon — entry list guard for this Boost-X round.
//
// POSTS.json names up to four X posts from a single public account,
// each one quoting a different @makefunai pool post and paired with a
// like on that target. X itself is out of reach here, so this program
// checks everything the addresses alone can prove and then writes the
// list back in ascending id order for the grader. A bad list stops
// the run with the reason on stderr instead of silently shrinking.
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

// Canonical x.com addresses only: no query string, no mobile host, no
// trailing path. BigInt keeps every digit of a long post id exact.
const pattern = /^https:\/\/x\.com\/([A-Za-z0-9_]{1,15})\/status\/([0-9]{10,})$/;

// First @makefunai post in this round's pool. A quote answering the
// pool is necessarily newer than the floor post itself.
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
  if (list.length < 1) reject("posts must name at least one address");
  if (list.length > 4) reject("posts must name at most four addresses");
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

// One entrant account for the whole list, and never the house account
// whose posts make up the pool being answered.
const owners = new Set(entries.map((entry) => entry.handle));
if (owners.size !== 1) reject("every post must belong to the same account");
if (owners.has("makefunai")) reject("the house account cannot enter its own pool");

// Distinct posts, listed once each, all newer than the pool floor:
// recycled or repeated addresses are refused here, not by the grader.
if (new Set(entries.map((entry) => entry.id)).size !== entries.length) {
  reject("post ids must all differ");
}
if (new Set(entries.map((entry) => entry.address)).size !== entries.length) {
  reject("post addresses must all differ");
}
// Oarlock Grotto Beacon round guard: pool-era posts only.
if (entries.some((entry) => entry.id <= poolFloor)) {
  reject("every post must be newer than the pool floor post");
}

// Final list for this round: four quotes, each answering a distinct
// pool post and paired with a like on that target, confirmed before
// this commit. Ascending id order is chronological order, which is
// how the grader reads the entry back.
if (entries.length !== 4) reject("this round hands in exactly four posts");
entries.sort((left, right) => (left.id < right.id ? -1 : 1));

mkdirSync(outputDir, { recursive: true });
writeFileSync(
  join(outputDir, "POSTS.json"),
  JSON.stringify({ posts: entries.map((entry) => entry.address) }, null, 2) + "\n",
);
console.log(`wrote ${entries.length} post(s) for @${entries[0].handle}`);
