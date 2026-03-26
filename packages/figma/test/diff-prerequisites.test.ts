import { describe, expect, it, vi } from "vitest";

// @ts-expect-error CommonJS module without type definitions
import { runFigmaDiffCommand } from "../src/figma/commands/diff.cjs";

function context(overrides: Record<string, unknown> = {}) {
  return {
    sub: "diff.pixels",
    cleanRest: ["1:1", "1:2", "--out=/tmp/diff.png"],
    runtime: {
      fs: {
        existsSync: () => false,
        unlinkSync: () => undefined,
        writeFileSync: () => undefined,
      },
      path: require("node:path"),
      os: require("node:os"),
      cdpCommand: vi.fn().mockResolvedValue({ base64: Buffer.from("png").toString("base64") }),
      execSync: vi.fn(),
    },
    analysisOps: {},
    ...overrides,
  };
}

describe("figma pixel diff prerequisites", () => {
  it("names ImageMagick when the binary is missing", async () => {
    const ctx = context();
    const error: NodeJS.ErrnoException = new Error("spawnSync magick ENOENT");
    error.code = "ENOENT";
    ctx.runtime.execSync = vi.fn(() => {
      throw error;
    });

    await expect(runFigmaDiffCommand(ctx)).rejects.toThrow(
      "diff.pixels needs ImageMagick. Install it so the 'magick' command is on PATH.",
    );
  });

  it("keeps the compare output when the diff is written", async () => {
    const ctx = context();
    ctx.runtime.fs.existsSync = () => true;
    ctx.runtime.execSync = vi.fn(() => {
      const error = new Error("pixel difference") as Error & { stdout: string };
      error.stdout = "1.23%";
      throw error;
    });

    await expect(runFigmaDiffCommand(ctx)).resolves.toContain("Diff saved to /tmp/diff.png");
  });
});
