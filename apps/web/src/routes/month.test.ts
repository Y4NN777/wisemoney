import { describe, expect, it } from "vitest";
import { parseMonthSearch } from "./month.tsx";

describe("month search", () => {
  it("keeps a real month and drops anything else", () => {
    expect(parseMonthSearch({ month: "2026-11" })).toEqual({ month: "2026-11" });
    for (const month of ["2026-13", "1969-12", "0000-01", "2026-1", "x", 202611, undefined]) expect(parseMonthSearch({ month })).toEqual({});
  });
});
