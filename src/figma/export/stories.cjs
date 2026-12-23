function parseVariantName(name) {
  const props = {};
  for (const part of name.split(",")) {
    const [k, v] = part.split("=").map((s) => s.trim());
    if (k && v) props[k] = v;
  }
  return props;
}

function variantNameToId(name) {
  return name.replace(/[=,\s]+/g, "").replace(/[^a-zA-Z0-9]/g, "");
}

function toPascalCase(str) {
  return str
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join("");
}

function createStoriesExport(deps = {}) {
  const cdpCommand = deps.cdpCommand;

  async function figmaExportStories() {
    const components = await cdpCommand("components", {}, 120000);
    if (!components || !Array.isArray(components)) throw new Error("No components found");

    const groups = new Map();
    for (const comp of components) {
      let key;
      if (comp.componentSetId) key = `set:${comp.componentSetId}`;
      else if (comp.name.includes("/")) key = `name:${comp.name.split("/")[0]}`;
      else key = `id:${comp.id}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(comp);
    }

    const files = [];
    for (const [key, comps] of groups) {
      const baseName = comps[0].name.includes("/")
        ? comps[0].name.split("/")[0]
        : comps[0].name.replace(/,.*/, "").trim();
      const componentName = toPascalCase(baseName);
      const isComponentSet = key.startsWith("set:");

      if (isComponentSet && comps.length > 1) {
        const allProps = new Map();
        for (const comp of comps) {
          const parsed = parseVariantName(comp.name);
          for (const [k, v] of Object.entries(parsed)) {
            if (!allProps.has(k)) allProps.set(k, new Set());
            allProps.get(k).add(v);
          }
        }

        const propDefs = [];
        const propTypes = [];
        for (const [name, values] of allProps) {
          const vals = [...values];
          if (vals.length === 2 && vals.includes("true") && vals.includes("false")) {
            propDefs.push(`  ${name}?: boolean;`);
            propTypes.push({ name, type: "boolean" });
          } else {
            propDefs.push(`  ${name}?: ${vals.map((v) => `'${v}'`).join(" | ")};`);
            propTypes.push({ name, type: "union" });
          }
        }

        let tsx = "import React from 'react'\n\n";
        tsx += `export interface ${componentName}Props {\n${propDefs.join("\n")}\n}\n\n`;
        tsx += `export function ${componentName}({ ${propTypes.map((p) => p.name).join(", ")} }: ${componentName}Props) {\n`;
        for (const comp of comps) {
          const parsed = parseVariantName(comp.name);
          const conditions = propTypes.map((p) => {
            const val = parsed[p.name];
            if (p.type === "boolean") return val === "true" ? p.name : `!${p.name}`;
            return `${p.name} === '${val}'`;
          });
          tsx += `  if (${conditions.join(" && ")}) return <>${componentName} ${comp.name}</>\n`;
        }
        tsx += "  return null\n}\n";
        files.push({ path: `${componentName}.tsx`, content: tsx });

        let stories = `import type { Meta, StoryObj } from '@storybook/react'\nimport { ${componentName} } from './${componentName}'\n\n`;
        stories += `export default { title: '${componentName}', component: ${componentName} } satisfies Meta<typeof ${componentName}>\n\n`;
        for (const comp of comps) {
          const parsed = parseVariantName(comp.name);
          const storyName = variantNameToId(comp.name);
          const storyArgs = propTypes.map((p) => {
            const val = parsed[p.name];
            if (p.type === "boolean") return `${p.name}: ${val}`;
            return `${p.name}: '${val}'`;
          });
          stories += `export const ${storyName}: StoryObj<typeof ${componentName}> = { args: { ${storyArgs.join(", ")} } }\n`;
        }
        files.push({ path: `${componentName}.stories.tsx`, content: stories });
      } else {
        let stories = "import React from 'react'\nimport type { Meta, StoryObj } from '@storybook/react'\n\n";
        stories += `export default { title: '${componentName}' } satisfies Meta\n\n`;
        for (const comp of comps) {
          const storyName = toPascalCase(comp.name.includes("/") ? comp.name.split("/").pop() : comp.name);
          stories += `export const ${storyName || "Default"}: StoryObj = {\n  render: () => <>${comp.name}</>\n}\n`;
        }
        files.push({ path: `${componentName}.stories.tsx`, content: stories });
      }
    }

    return files;
  }

  return { figmaExportStories, parseVariantName, variantNameToId, toPascalCase };
}

module.exports = { createStoriesExport };
