import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/*
 * npm への公開（.github/workflows/publish.yml）の pnpm publish と、CI（ci.yml）でそれを公開せずに動かす
 * dry-run の引数がそろっていることを確かめる。dry-run で確かめた引数と違う引数で公開すると、
 * dry-run が通っても公開で落ちうる（docs/releasing.md の「npm への公開」）。
 */

const workflows = join(import.meta.dirname, "..", ".github", "workflows");

/** ワークフローの run: に書いた pnpm publish の引数（1 か所だけのはず） */
function publishArgs(file: string): string[] {
  const lines = readFileSync(join(workflows, file), "utf8")
    .split("\n")
    .map((line) => /^\s*run:\s*pnpm publish\s+(.*)$/.exec(line)?.[1])
    .filter((args): args is string => args !== undefined);
  expect(lines, `${file} の pnpm publish`).toHaveLength(1);
  return (lines[0] ?? "").trim().split(/\s+/);
}

/**
 * 比べる形にする。--tag とその値（公開では版から決め、dry-run では next）、
 * --provenance（GitHub Actions の OIDC が要り、dry-run では作れない）、--dry-run は除く
 */
function comparable(args: string[]): string[] {
  const rest: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? "";
    if (arg === "--tag") {
      i++;
      continue;
    }
    if (arg === "--provenance" || arg === "--dry-run") continue;
    rest.push(arg);
  }
  return rest.sort();
}

describe("pnpm publish の引数", () => {
  const publish = publishArgs("publish.yml");
  const dryRun = publishArgs("ci.yml");

  it("公開は、出所の証明を求め、dist-tag を付ける", () => {
    expect(publish).toContain("--provenance");
    expect(publish).toContain("--tag");
    expect(publish).not.toContain("--dry-run");
  });

  it("タグを取り出した状態（HEAD がブランチに付いていない）でも止まらないよう、git の確認を切っている", () => {
    expect(publish).toContain("--no-git-checks");
  });

  it("CI の dry-run は、公開しない", () => {
    expect(dryRun).toContain("--dry-run");
  });

  it("CI の dry-run は、--tag と --provenance のほかは、公開と同じ引数で動かす", () => {
    expect(comparable(dryRun)).toEqual(comparable(publish));
  });
});
