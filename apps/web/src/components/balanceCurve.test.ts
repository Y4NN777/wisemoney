import { describe, expect, it } from "vitest";
import { balanceCurve } from "./balanceCurve.ts";

const RANGE = { start: 0, end: 100 };
const BOX = { right: 90, bottom: 60 };

describe("balance curve", () => {
  it("runs from the left edge to the dot, higher when there is more money", () => {
    const curve = balanceCurve([{ timestamp: 0, balance: 100 }, { timestamp: 50, balance: 300 }, { timestamp: 100, balance: 200 }], RANGE, BOX);
    expect(curve.line.startsWith("M0 60")).toBe(true);
    expect(curve.line).toContain("45 15");
    expect(curve.line.endsWith("90 37.5")).toBe(true);
    expect(curve.end).toEqual({ x: 90, y: 37.5 });
  });

  it("is a level line when the balance did not move, or on the first instant of a month", () => {
    expect(balanceCurve([{ timestamp: 0, balance: 5 }, { timestamp: 100, balance: 5 }], RANGE, BOX).end).toEqual({ x: 90, y: 37.5 });
    expect(balanceCurve([{ timestamp: 0, balance: 5 }], { start: 0, end: 0 }, BOX).line).not.toContain("NaN");
  });
});
