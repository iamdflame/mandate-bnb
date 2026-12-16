import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { COLUMNS, missingColumns } from "../db/tables";

const source = readFileSync(join(__dirname, "../db/tables.ts"), "utf8").replace(/\r\n/g, "\n");

describe("table changes at a cold start", () => {
  it("leaves a column that is already there alone, so no ALTER queues readers behind it", () => {
    const all = new Set(COLUMNS.map((c) => `${c.table}.${c.column}`));
    expect(missingColumns(all)).toEqual([]);
    all.delete("kernel_jobs.status");
    expect(missingColumns(all).map((c) => c.column)).toEqual(["status"]);
  });

  it("names every entry after the table it creates, since that name is what the catalogue is asked for", () => {
    const list = source.slice(source.indexOf("const STATEMENTS"), source.indexOf("export const COLUMNS"));
    const names = [...list.matchAll(/^ {4}name: "(\w+)"/gm)].map((m) => m[1]!);
    expect(names.length).toBeGreaterThan(20);
    for (const n of names) expect(list, `${n} is looked up as a table and creates none of that name`).toMatch(new RegExp(`create table if not exists ${n} \\(`));
  });

  it("alters a table only with a limit on how long it waits for the lock", () => {
    expect(source).not.toMatch(/pg!`\s*alter table/i);
  });
});
