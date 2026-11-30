import { describe, it, expect } from "vitest";
import { getCountdownParts, LAUNCH_TARGET_MS } from "../LaunchCountdownBanner";

describe("LaunchCountdownBanner countdown helpers", () => {
  it("targets January 1, 2027 00:00:00 IST", () => {
    expect(LAUNCH_TARGET_MS).toBe(new Date("2027-01-01T00:00:00+05:30").getTime());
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
});
