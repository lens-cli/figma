import { describe, expect, it, vi } from "vitest";

// @ts-expect-error CommonJS module without type definitions
import { createStoriesExport } from "../src/figma/export/stories.cjs";

describe("figma stories export", () => {
  it("groups component sets into tsx and story files", async () => {
    const cdpCommand = vi.fn().mockResolvedValue([
      { id: "1:1", name: "Size=Large, State=Default", componentSetId: "set-1" },
      { id: "1:2", name: "Size=Small, State=Hover", componentSetId: "set-1" },
    ]);
    const storiesExport = createStoriesExport({ cdpCommand });

    const files = await storiesExport.figmaExportStories();

    expect(cdpCommand).toHaveBeenCalledWith("components", {}, 120000);
    expect(files).toHaveLength(2);
    expect(files[0]?.path).toBe("SizeLarge.tsx");
    expect(files[0]?.content).toContain("export interface SizeLargeProps");
    expect(files[1]?.path).toBe("SizeLarge.stories.tsx");
    expect(files[1]?.content).toContain("export const SizeLargeStateDefault");
    expect(files[1]?.content).toContain("export const SizeSmallStateHover");
  });

  it("emits story files for standalone components", async () => {
    const cdpCommand = vi.fn().mockResolvedValue([{ id: "2:1", name: "Card / Default" }]);
    const storiesExport = createStoriesExport({ cdpCommand });

    const files = await storiesExport.figmaExportStories();

    expect(files).toEqual([
      expect.objectContaining({ path: "Card.stories.tsx" }),
    ]);
    expect(files[0]?.content).toContain("export default { title: 'Card' }");
    expect(files[0]?.content).toContain("export const Default");
  });
});
