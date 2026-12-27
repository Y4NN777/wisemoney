import { describe, expect, it } from "vitest";
import { toggleValue } from "./ReminderSettingsSection.tsx";

describe("toggleValue", () => {
  it("adds in order and removes", () => {
    expect(toggleValue([7, 0], 3)).toEqual([0, 3, 7]);
    expect(toggleValue([0, 3, 7], 3)).toEqual([0, 7]);
  });

  it("keeps the last value, so a reminder that is on always has a moment", () => {
    expect(toggleValue([90], 90)).toEqual([90]);
  });
});
