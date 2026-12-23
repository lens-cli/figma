function createRenderCore(deps = {}) {
  const cdpCommand = deps.cdpCommand;
  const parseDesignJSX = deps.parseDesignJSX;

  async function figmaRender(jsxStr, opts = {}) {
    const tree = parseDesignJSX(jsxStr);
    if (!tree) throw new Error("Failed to parse JSX");
    return cdpCommand("create-from-tree", { tree, ...opts });
  }

  return { figmaRender };
}

module.exports = { createRenderCore };
