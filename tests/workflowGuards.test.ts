import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function readWorkflow(name: string): string {
  return readFileSync(
    path.join(process.cwd(), ".github/workflows", name),
    "utf-8",
  );
}

describe("workflow SHA guards", () => {
  const deploy = readWorkflow("deploy.yml");
  const sync = readWorkflow("sync-patches.yml");

  it("deploy checks out the caller-provided ref and asserts HEAD matches it", () => {
    expect(deploy).toContain("ref: ${{ inputs.ref || github.sha }}");
    expect(deploy).toContain("git rev-parse HEAD");
    expect(deploy).toContain("체크아웃 커밋");
    expect(deploy).toContain("checked_out_sha: ${{ steps.resolve-ref.outputs.checked_out_sha }}");
  });

  it("deploy stamps the build id from the asserted checkout, not the trigger SHA", () => {
    expect(deploy).toContain(
      "BUILD_COMMIT_SHA: ${{ steps.resolve-ref.outputs.checked_out_sha }}",
    );
    expect(deploy).not.toContain(
      "BUILD_COMMIT_SHA: ${{ inputs.ref || github.sha }}",
    );
  });

  it("deploy skips bot push events so the reusable-call path stays the single deploy route", () => {
    expect(deploy).toContain("github-actions[bot]");
  });

  it("sync passes the freshly pushed data commit to deploy and then verifies live", () => {
    expect(sync).toContain("sha: ${{ steps.commit.outputs.sha }}");
    expect(sync).toContain("ref: ${{ needs.ingest.outputs.sha }}");
    expect(sync).toContain("needs: [ingest, deploy]");
    expect(sync).toContain("verify:live");
  });
});
