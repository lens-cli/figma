function createPathTransform() {
  function parseSVGPath(d) {
    const commands = [];
    const re = /([MmLlHhVvCcSsQqTtAaZz])\s*([\d\s,.\-e+]*)/g;
    let match;
    while ((match = re.exec(d)) !== null) {
      const cmd = match[1];
      const argsStr = match[2].trim();
      const args = argsStr ? argsStr.split(/[\s,]+/).map(Number) : [];
      commands.push({ cmd, args });
    }
    return commands;
  }

  function stringifySVGPath(commands) {
    return commands.map((c) => c.cmd + (c.args.length ? " " + c.args.join(" ") : "")).join(" ");
  }

  function transformPath(commands, { tx = 0, ty = 0, sx = 1, sy = 1, flipX = false, flipY = false }) {
    const fX = flipX ? -1 : 1;
    const fY = flipY ? -1 : 1;

    return commands.map(({ cmd, args }) => {
      const isRelative = cmd === cmd.toLowerCase();
      const letter = cmd.toUpperCase();
      const newArgs = [...args];

      switch (letter) {
        case "M": case "L": case "T":
          for (let i = 0; i < newArgs.length; i += 2) {
            newArgs[i] = newArgs[i] * sx * fX + (isRelative ? 0 : tx);
            newArgs[i + 1] = newArgs[i + 1] * sy * fY + (isRelative ? 0 : ty);
          }
          break;
        case "H":
          for (let i = 0; i < newArgs.length; i++) newArgs[i] = newArgs[i] * sx * fX + (isRelative ? 0 : tx);
          break;
        case "V":
          for (let i = 0; i < newArgs.length; i++) newArgs[i] = newArgs[i] * sy * fY + (isRelative ? 0 : ty);
          break;
        case "C":
          for (let i = 0; i < newArgs.length; i += 6) {
            newArgs[i] = newArgs[i] * sx * fX + (isRelative ? 0 : tx);
            newArgs[i + 1] = newArgs[i + 1] * sy * fY + (isRelative ? 0 : ty);
            newArgs[i + 2] = newArgs[i + 2] * sx * fX + (isRelative ? 0 : tx);
            newArgs[i + 3] = newArgs[i + 3] * sy * fY + (isRelative ? 0 : ty);
            newArgs[i + 4] = newArgs[i + 4] * sx * fX + (isRelative ? 0 : tx);
            newArgs[i + 5] = newArgs[i + 5] * sy * fY + (isRelative ? 0 : ty);
          }
          break;
        case "S": case "Q":
          for (let i = 0; i < newArgs.length; i += 4) {
            newArgs[i] = newArgs[i] * sx * fX + (isRelative ? 0 : tx);
            newArgs[i + 1] = newArgs[i + 1] * sy * fY + (isRelative ? 0 : ty);
            newArgs[i + 2] = newArgs[i + 2] * sx * fX + (isRelative ? 0 : tx);
            newArgs[i + 3] = newArgs[i + 3] * sy * fY + (isRelative ? 0 : ty);
          }
          break;
        case "A":
          for (let i = 0; i < newArgs.length; i += 7) {
            newArgs[i] = newArgs[i] * sx;
            newArgs[i + 1] = newArgs[i + 1] * sy;
            if (flipX !== flipY) newArgs[i + 4] = newArgs[i + 4] === 1 ? 0 : 1;
            newArgs[i + 5] = newArgs[i + 5] * sx * fX + (isRelative ? 0 : tx);
            newArgs[i + 6] = newArgs[i + 6] * sy * fY + (isRelative ? 0 : ty);
          }
          break;
        case "Z":
          break;
      }

      return { cmd, args: newArgs.map((n) => Math.round(n * 1000) / 1000) };
    });
  }

  return {
    parseSVGPath,
    stringifySVGPath,
    transformPath,
  };
}

module.exports = { createPathTransform };
