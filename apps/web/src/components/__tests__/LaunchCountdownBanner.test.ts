import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it, expect } from "vitest";
import LaunchCountdownBanner from "../LaunchCountdownBanner";

function extractVisibleText(html: string): string {
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

describe("LaunchCountdownBanner", () => {
  it("renders only big Coming Soon text in desktop mode", () => {
    const html = renderToStaticMarkup(createElement(LaunchCountdownBanner));

    expect(html).toContain('aria-label="Coming Soon"');
    expect(extractVisibleText(html)).toBe("Coming Soon");
    expect(html).not.toContain("Countdown");
    expect(html).not.toContain("WELCOME2027");
    expect(html).not.toContain("Explore Catalog");
    expect(html).not.toContain("Shop 2027 Drops");
  });

  it("renders only big Coming Soon text in compact mobile mode", () => {
    const html = renderToStaticMarkup(createElement(LaunchCountdownBanner, { compact: true }));

    expect(html).toContain('aria-label="Coming Soon"');
    expect(extractVisibleText(html)).toBe("Coming Soon");
    expect(html).not.toContain("DAYS");
    expect(html).not.toContain("HRS");
    expect(html).not.toContain("WELCOME2027");
    expect(html).not.toContain("Browse 2027 Preview Catalog");
  });
});
