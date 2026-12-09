/**
 * Writes src/data/changelog.json from the git history: every change shipped
 * since the restart on 8 Sep, newest first, as committed. /changelog renders it.
 *
 *   node src/scripts/changelog.mjs
 *
 * Run it before a deploy (the deployment uploads no .git, so the page reads
 * the committed file). Merges, reverts and commits that only touch tests are
 * left out; every other subject is already written as a release note.
 */
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const SINCE = "2026-09-08";
// "Changelog data" commits only refresh the file this writes, so they are not changes to list.
const SKIP = /^(Merge |Revert |Tests?:|Smoke\b|Changelog data)/;

// A bare date means that day at the current time of day to git, so 8 Sep's first commits fell out as the clock moved: midnight UTC, said outright.
const raw = execFileSync("git", ["log", `--since=${SINCE}T00:00:00Z`, "--date=iso-strict", "--format=%H%x1f%ad%x1f%s%x1f%b%x1e"], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });

/** The body's first paragraph as a sentence or two: no trailers, no lists, cut at a sentence end. */
function noteOf(body) {
  const para = body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .find((p) => p && !/^(Co-Authored-By|Signed-off-by):/i.test(p) && !/^[-*] /.test(p));
  if (!para) return null;
  // No em dashes in anything a person reads: our own words, so the punctuation is ours to change.
  const flat = para.replace(/\s+/g, " ").replace(/\s*—\s*/g, ", ").trim();
  const cut = flat.length <= 320 ? flat : flat.slice(0, 320);
  const end = flat.length <= 320 ? cut.length - 1 : cut.lastIndexOf(". ");
  let note = end > 120 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(" "))}…`;
  // A paragraph that introduces a list ends on a colon: end on the sentence before it.
  if (/:$/.test(note)) {
    const i = note.lastIndexOf(". ");
    note = i > 60 ? note.slice(0, i + 1) : note.replace(/:$/, ".");
  }
  return note;
}

const entries = raw
  .split("\x1e")
  .map((r) => r.trim())
  .filter(Boolean)
  .map((r) => {
    const [sha, at, title, body = ""] = r.split("\x1f");
    return { sha: sha.slice(0, 7), at, title: title.trim().replace(/\s*—\s*/g, ", "), note: noteOf(body) };
  })
  .filter((e) => !SKIP.test(e.title));

const days = new Set(entries.map((e) => e.at.slice(0, 10))).size;
writeFileSync("src/data/changelog.json", `${JSON.stringify({ since: SINCE, generatedAt: new Date().toISOString(), changes: entries.length, days, entries }, null, 1)}\n`);
console.log(`changelog: ${entries.length} changes on ${days} days since ${SINCE}`);
