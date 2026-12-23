function parseDesignJSX(jsx) {
  const str = jsx.trim();
  let i = 0;

  function skipWhitespace() {
    while (i < str.length && /\s/.test(str[i])) i++;
  }

  function parseString(quote) {
    i++;
    let s = "";
    while (i < str.length && str[i] !== quote) s += str[i++];
    i++;
    return s;
  }

  function parseExpression() {
    i++;
    let depth = 1;
    let expr = "";
    while (i < str.length && depth > 0) {
      if (str[i] === "{") depth++;
      else if (str[i] === "}") {
        depth--;
        if (depth === 0) {
          i++;
          break;
        }
      }
      expr += str[i++];
    }

    expr = expr.trim();
    if (expr === "true") return true;
    if (expr === "false") return false;
    if (expr === "null") return null;
    if (/^-?\d+(\.\d+)?$/.test(expr)) return parseFloat(expr);
    if ((expr.startsWith('"') && expr.endsWith('"')) || (expr.startsWith("'") && expr.endsWith("'"))) {
      return expr.slice(1, -1);
    }
    return expr;
  }

  function parseProps() {
    const props = {};
    skipWhitespace();
    while (i < str.length && str[i] !== ">" && str[i] !== "/") {
      let name = "";
      while (i < str.length && /[a-zA-Z0-9_-]/.test(str[i])) name += str[i++];
      if (!name) break;
      skipWhitespace();
      if (str[i] === "=") {
        i++;
        skipWhitespace();
        if (str[i] === '"' || str[i] === "'") props[name] = parseString(str[i]);
        else if (str[i] === "{") props[name] = parseExpression();
        else {
          let value = "";
          while (i < str.length && !/[\s>\/]/.test(str[i])) value += str[i++];
          props[name] = isNaN(value) ? value : parseFloat(value);
        }
      } else {
        props[name] = true;
      }
      skipWhitespace();
    }
    return props;
  }

  function parseNode() {
    skipWhitespace();
    if (i >= str.length) return null;

    if (str[i] !== "<") {
      let text = "";
      while (i < str.length && str[i] !== "<") text += str[i++];
      text = text.trim();
      return text || null;
    }

    if (str[i] === "<" && str[i + 1] === "/") return null;

    i++;
    let type = "";
    while (i < str.length && /[a-zA-Z0-9_]/.test(str[i])) type += str[i++];
    skipWhitespace();
    const props = parseProps();
    skipWhitespace();

    if (str[i] === "/") {
      i++;
      if (str[i] === ">") i++;
      return { type, props, children: [] };
    }

    i++;
    const children = [];
    while (i < str.length) {
      skipWhitespace();
      if (str[i] === "<" && str[i + 1] === "/") {
        i += 2;
        while (i < str.length && str[i] !== ">") i++;
        i++;
        break;
      }
      const child = parseNode();
      if (child !== null) children.push(child);
      else break;
    }

    return { type, props, children };
  }

  return parseNode();
}

module.exports = { parseDesignJSX };
