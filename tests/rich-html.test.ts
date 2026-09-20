import { describe, it, expect } from "vitest";
import { hydrateRichHtml } from "@/lib/rich-html";

describe("hydrateRichHtml", () => {
  it("turns Base mention markdown into an avatar mention", () => {
    const html = hydrateRichHtml(
      '<p><strong>事项目标</strong> [@李沁烨](https://s3-imfile.feishucdn.com/static-resource/avatar/v3_0014o_64c82f1f-15cf-4029-ae47-bff6aff9f0eg_32.webp)</p>',
    );
    expect(html).toContain("https://s3-imfile.feishucdn.com/static-resource/avatar/v3_0014o_64c82f1f-15cf-4029-ae47-bff6aff9f0eg_32.webp");
    expect(html).toContain("mention-avatar");
    expect(html).toContain("李沁烨");
    expect(html).toContain('class="mention"');
  });

  it("turns markdown images into img tags", () => {
    expect(hydrateRichHtml("![架构](https://cdn.example.com/a.png)")).toContain(
      '<img src="https://cdn.example.com/a.png" alt="架构">',
    );
  });

  it("turns non-image markdown links into anchors", () => {
    expect(hydrateRichHtml("[文档](https://example.com/doc)")).toContain(
      '<a href="https://example.com/doc"',
    );
  });
});
