import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PNG } from "pngjs";
import { describe, expect, it, vi } from "vitest";

// @ts-expect-error CommonJS module without type definitions
import { comparePngBuffers, formatMetric } from "../src/figma/diff/pixels.cjs";
// @ts-expect-error CommonJS module without type definitions
import { runFigmaDiffCommand } from "../src/figma/commands/diff.cjs";

function makePng(width: number, height: number, fill: [number, number, number, number]) {
  const png = new PNG({ width, height });
  for (let i = 0; i < png.data.length; i += 4) {
    png.data[i] = fill[0];
    png.data[i + 1] = fill[1];
    png.data[i + 2] = fill[2];
    png.data[i + 3] = fill[3];
  }
  return PNG.sync.write(png);
}

function withPixel(buffer: Buffer, x: number, y: number, rgba: [number, number, number, number]) {
  const png = PNG.sync.read(buffer);
  const offset = (png.width * y + x) * 4;
  png.data[offset] = rgba[0];
  png.data[offset + 1] = rgba[1];
  png.data[offset + 2] = rgba[2];
  png.data[offset + 3] = rgba[3];
  return PNG.sync.write(png);
}

const white = makePng(2, 2, [255, 255, 255, 255]);

describe("pixel diff", () => {
  it("reports no difference for identical images", () => {
    const result = comparePngBuffers(white, white);

    expect(result.ae).toBe(0);
    expect(result.percent).toBe(0);
    expect(result.totalPixels).toBe(4);
    expect(result.psnr).toBeNull();
    expect(result.rmse).toBe(0);
  });

  it("counts a single changed pixel and its share of the image", () => {
    const changed = withPixel(white, 1, 1, [0, 0, 0, 255]);
    const result = comparePngBuffers(white, changed);

    expect(result.ae).toBe(1);
    expect(result.percent).toBe(25);
    expect(result.pae).toBe(1);
    expect(result.mae).toBeCloseTo(0.1875, 10);
    expect(result.rmse).toBeCloseTo(Math.sqrt(3 / 16), 10);
    expect(result.psnr).toBeCloseTo(10 * Math.log10(16 / 3), 8);
  });

  it("weighs colour by alpha for a half-transparent change", () => {
    const opaque = makePng(1, 1, [255, 0, 0, 255]);
    const half = makePng(1, 1, [255, 0, 0, 128]);
    const result = comparePngBuffers(opaque, half);

    // Red contributes 127 and alpha contributes 127, each squared, over four
    // channels: the only two non-zero deltas in the pixel.
    expect(result.mae).toBeCloseTo(254 / 1020, 10);
    expect(result.rmse).toBeCloseTo(Math.sqrt((2 * 127 * 127) / 4) / 255, 10);
    expect(result.psnr).toBeCloseTo(10 * Math.log10(65025 / 8064.5), 8);
    expect(result.pae).toBeCloseTo(127 / 255, 10);
  });

  it("produces a diff image the same size as the inputs", () => {
    const changed = withPixel(white, 0, 0, [0, 0, 0, 255]);
    const result = comparePngBuffers(white, changed);
    const diff = PNG.sync.read(result.png);

    expect(diff.width).toBe(2);
    expect(diff.height).toBe(2);
    expect([diff.data[0], diff.data[1], diff.data[2], diff.data[3]]).toEqual([255, 0, 0, 255]);
  });

  it("treats an opaque-to-transparent change as a full difference", () => {
    const opaque = makePng(1, 1, [255, 255, 255, 255]);
    const transparent = makePng(1, 1, [255, 255, 255, 0]);
    const result = comparePngBuffers(opaque, transparent);

    expect(result.ae).toBe(1);
    expect(result.mae).toBe(1);
    expect(result.rmse).toBe(1);
    expect(result.psnr).toBe(0);
    expect(result.pae).toBe(1);
  });

  it("ignores colour hidden behind full transparency", () => {
    const hiddenRed = makePng(1, 1, [255, 0, 0, 0]);
    const hiddenBlue = makePng(1, 1, [0, 0, 255, 0]);

    expect(comparePngBuffers(hiddenRed, hiddenBlue).ae).toBe(0);
  });

  it("rejects images of different sizes with both dimensions in the message", () => {
    const wider = makePng(3, 2, [255, 255, 255, 255]);

    expect(() => comparePngBuffers(white, wider)).toThrow("Images differ in size: 2x2 vs 3x2");
  });

  it("rejects a buffer that is not a PNG", () => {
    expect(() => comparePngBuffers(Buffer.from("not a png"), white)).toThrow("The first image is not a readable PNG");
  });

  it("formats every supported metric", () => {
    const changed = withPixel(white, 0, 0, [0, 0, 0, 255]);
    const result = comparePngBuffers(white, changed);

    expect(formatMetric(result, "AE")).toBe("AE 1 (25.000% of 4 pixels)");
    expect(formatMetric(result, "MAE")).toBe("MAE 0.187500");
    expect(formatMetric(result, "RMSE")).toBe("RMSE 0.433013");
    expect(formatMetric(result, "PSNR")).toBe("PSNR 7.27");
    expect(formatMetric(result, "PAE")).toBe("PAE 1.000000");
    expect(formatMetric(comparePngBuffers(white, white), "PSNR")).toBe("PSNR inf (images identical)");
    expect(() => formatMetric(result, "NOPE")).toThrow("Unknown metric: NOPE");
  });
});

describe("diff.pixels command", () => {
  it("writes the diff and reports the metric without any external binary", async () => {
    const changed = withPixel(white, 0, 0, [0, 0, 0, 255]);
    const outFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "figma-pixels-")), "diff.png");
    const cdpCommand = vi
      .fn()
      .mockResolvedValueOnce({ base64: white.toString("base64") })
      .mockResolvedValueOnce({ base64: changed.toString("base64") });

    const result = await runFigmaDiffCommand({
      sub: "diff.pixels",
      cleanRest: ["1:1", "1:2", `--out=${outFile}`],
      runtime: { fs, path, os, cdpCommand },
      analysisOps: {},
    });

    expect(result).toContain(`Diff saved to ${outFile}`);
    expect(result).toContain("AE 1 (25.000% of 4 pixels)");
    expect(fs.existsSync(outFile)).toBe(true);
    expect(cdpCommand).toHaveBeenCalledTimes(2);
  });
});
