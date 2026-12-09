import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { afterEach, describe, it, expect, vi } from "vitest";
import LaunchCountdownBanner, {
  CELEBRATION_WINDOW_MS,
  getCountdownParts,
  LAUNCH_CONFETTI_COLORS,
  LAUNCH_PROMO_CODE,
  LAUNCH_TARGET_MS,
  shouldTriggerLaunchCelebration,
} from "../LaunchCountdownBanner";

describe("LaunchCountdownBanner countdown & celebration helpers", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("targets January 1, 2027 00:00:00 IST", () => {
    expect(LAUNCH_TARGET_MS).toBe(new Date("2027-01-01T00:00:00+05:30").getTime());
  });

  it("uses the expected brand confetti colors and promo code", () => {
    expect(LAUNCH_CONFETTI_COLORS).toEqual(["#F97316", "#FB923C", "#FACC15", "#FFFFFF"]);
    expect(LAUNCH_PROMO_CODE).toBe("WELCOME2027");
    expect(CELEBRATION_WINDOW_MS).toBe(5000);
  });

  it("computes remaining days, hours, minutes, and seconds before January 2027", () => {
    const now = new Date("2026-11-30T13:20:39+05:30").getTime();
    const parts = getCountdownParts(LAUNCH_TARGET_MS, now);

    expect(parts).toEqual({
      days: 31,
      hours: 10,
      minutes: 39,
      seconds: 21,
      isLive: false,
    });
  });

  it("returns zeroed timer with isLive true at or after January 1, 2027", () => {
    const atLaunch = getCountdownParts(LAUNCH_TARGET_MS, LAUNCH_TARGET_MS);
    expect(atLaunch).toEqual({
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      isLive: true,
    });

    const afterLaunch = getCountdownParts(LAUNCH_TARGET_MS, LAUNCH_TARGET_MS + 60_000);
    expect(afterLaunch).toEqual({
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      isLive: true,
    });
  });

  it("triggers launch celebration only inside the 5-second zero-crossing window", () => {
    // Before launch
    expect(shouldTriggerLaunchCelebration(LAUNCH_TARGET_MS, LAUNCH_TARGET_MS - 1000)).toBe(false);
    expect(shouldTriggerLaunchCelebration(LAUNCH_TARGET_MS, LAUNCH_TARGET_MS - 1)).toBe(false);

    // Right at zero and within 5 seconds after zero
    expect(shouldTriggerLaunchCelebration(LAUNCH_TARGET_MS, LAUNCH_TARGET_MS)).toBe(true);
    expect(shouldTriggerLaunchCelebration(LAUNCH_TARGET_MS, LAUNCH_TARGET_MS + 1200)).toBe(true);
    expect(shouldTriggerLaunchCelebration(LAUNCH_TARGET_MS, LAUNCH_TARGET_MS + 4999)).toBe(true);

    // At or past the 5-second cutoff (subsequent reloads/after launch day)
    expect(shouldTriggerLaunchCelebration(LAUNCH_TARGET_MS, LAUNCH_TARGET_MS + 5000)).toBe(false);
    expect(shouldTriggerLaunchCelebration(LAUNCH_TARGET_MS, LAUNCH_TARGET_MS + 60_000)).toBe(false);
    expect(
      shouldTriggerLaunchCelebration(LAUNCH_TARGET_MS, LAUNCH_TARGET_MS + 86_400_000),
    ).toBe(false);
  });

  it("renders pre-launch countdown UI before January 1, 2027", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-08T20:56:39+05:30"));

    const html = renderToStaticMarkup(
      createElement(MemoryRouter, null, createElement(LaunchCountdownBanner)),
    );

    expect(html).toContain("STARTING JANUARY 2027");
    expect(html).toContain("NEW YEAR EDITION");
    expect(html).toContain("E-Shopy 2027 Grand Launch");
    expect(html).toContain("Explore Catalog");
    expect(html).toContain("Days");
    expect(html).toContain("Hours");
    expect(html).toContain("Mins");
    expect(html).toContain("Secs");
    expect(html).not.toContain("WELCOME2027");
    expect(html).not.toContain("Launch Gift Unlocked");
  });

  it("renders live launch banner and gift card at and after launch time", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-01T00:00:00+05:30"));

    const desktopHtml = renderToStaticMarkup(
      createElement(MemoryRouter, null, createElement(LaunchCountdownBanner)),
    );

    expect(desktopHtml).toContain("🎉 LIVE NOW • 2027 EDITION");
    expect(desktopHtml).toContain("E-Shopy 2027 is Officially Live!");
    expect(desktopHtml).toContain(
      "Lifestyle services, curated flagship drops, and New Year rewards are now unlocked.",
    );
    expect(desktopHtml).toContain("Shop 2027 Drops");
    expect(desktopHtml).toContain("Launch Gift Unlocked");
    expect(desktopHtml).toContain("WELCOME2027");
    expect(desktopHtml).toContain("Extra 15% off your first order");
    expect(desktopHtml).not.toContain("Countdown to January 1, 2027");

    const compactHtml = renderToStaticMarkup(
      createElement(MemoryRouter, null, createElement(LaunchCountdownBanner, { compact: true })),
    );

    expect(compactHtml).toContain("🎉 LIVE NOW • 2027 EDITION");
    expect(compactHtml).toContain("E-Shopy 2027 is Officially Live!");
    expect(compactHtml).toContain("Launch Gift Unlocked");
    expect(compactHtml).toContain("WELCOME2027");
    expect(compactHtml).toContain("Shop 2027 Drops");
  });
});
