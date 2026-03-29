const { PNG } = require("pngjs");

function decode(buffer, label) {
  try {
    return PNG.sync.read(buffer);
  } catch (error) {
    throw new Error(`${label} is not a readable PNG: ${error.message}`);
  }
}

function comparePngBuffers(aBuffer, bBuffer) {
  const a = decode(aBuffer, "The first image");
  const b = decode(bBuffer, "The second image");

  if (a.width !== b.width || a.height !== b.height) {
    throw new Error(`Images differ in size: ${a.width}x${a.height} vs ${b.width}x${b.height}`);
  }

  const { width, height } = a;
  const totalPixels = width * height;
  const diff = new PNG({ width, height });

  let diffPixels = 0;
  let sumSquares = 0;
  let sumAbs = 0;
  let maxDelta = 0;

  for (let i = 0; i < a.data.length; i += 4) {
    const alphaA = a.data[i + 3];
    const alphaB = b.data[i + 3];
    let differs = false;

    // Compare colour after weighting by alpha, which is what a pixel looks
    // like over a background. Without it, hiding a pixel changes nothing in
    // the colour channels and an opaque-to-transparent edit reports a quarter
    // of its real error.
    for (let channel = 0; channel < 3; channel++) {
      const delta = (a.data[i + channel] * alphaA) / 255 - (b.data[i + channel] * alphaB) / 255;
      if (delta !== 0) differs = true;
      sumSquares += delta * delta;
      sumAbs += Math.abs(delta);
      if (Math.abs(delta) > maxDelta) maxDelta = Math.abs(delta);
    }

    const alphaDelta = alphaA - alphaB;
    if (alphaDelta !== 0) differs = true;
    sumSquares += alphaDelta * alphaDelta;
    sumAbs += Math.abs(alphaDelta);
    if (Math.abs(alphaDelta) > maxDelta) maxDelta = Math.abs(alphaDelta);

    if (differs) {
      diffPixels += 1;
      diff.data[i] = 255;
      diff.data[i + 1] = 0;
      diff.data[i + 2] = 0;
      diff.data[i + 3] = 255;
    } else {
      diff.data[i] = a.data[i];
      diff.data[i + 1] = a.data[i + 1];
      diff.data[i + 2] = a.data[i + 2];
      diff.data[i + 3] = 80;
    }
  }

  const channels = totalPixels * 4;
  const rmse = channels === 0 ? 0 : Math.sqrt(sumSquares / channels) / 255;
  const mae = channels === 0 ? 0 : sumAbs / channels / 255;

  return {
    width,
    height,
    totalPixels,
    diffPixels,
    percent: totalPixels === 0 ? 0 : (diffPixels / totalPixels) * 100,
    ae: diffPixels,
    mae,
    rmse,
    pae: maxDelta / 255,
    psnr: rmse === 0 ? null : 10 * Math.log10(1 / (rmse * rmse)),
    png: PNG.sync.write(diff),
  };
}

function formatMetric(result, metric = "AE") {
  switch (String(metric).toUpperCase()) {
    case "MAE":
      return `MAE ${result.mae.toFixed(6)}`;
    case "RMSE":
      return `RMSE ${result.rmse.toFixed(6)}`;
    case "PSNR":
      return result.psnr === null ? "PSNR inf (images identical)" : `PSNR ${result.psnr.toFixed(2)}`;
    case "PAE":
      return `PAE ${result.pae.toFixed(6)}`;
    case "AE":
      return `AE ${result.ae} (${result.percent.toFixed(3)}% of ${result.totalPixels} pixels)`;
    default:
      throw new Error(`Unknown metric: ${metric}. Use AE, MAE, RMSE, PSNR or PAE.`);
  }
}

module.exports = {
  comparePngBuffers,
  formatMetric,
};
