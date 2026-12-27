import { describe, expect, it } from "vitest";
import { getHomeMode } from "./homeMode.ts";

describe("getHomeMode", () => {
  it("stays in the first-transaction mode until a movement exists — setup is obsolete since capture creates the default account silently", () => {
    expect(getHomeMode(false)).toBe("first-transaction");
  });

  it("goes active once any movement is recorded", () => {
    expect(getHomeMode(true)).toBe("active");
  });
});
