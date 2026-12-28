import { describe, expect, it } from "vitest";
import {
  amountPlaceholder,
  convertMoney,
  currencyFractionDigits,
  currencyInputStep,
  currencyLabel,
  formatMoney,
  formatMoneyPlain,
  formatSignedMoney,
  majorUnitsInput,
  moneyParts,
  parseMajorUnits,
} from "./money.ts";

describe("currency minor units", () => {
  it("uses ISO fraction digits", () => {
    expect(currencyFractionDigits("XOF")).toBe(0);
    expect(currencyFractionDigits("JPY")).toBe(0);
    expect(currencyFractionDigits("USD")).toBe(2);
    expect(currencyFractionDigits("KWD")).toBe(3);
  });

  it("parses and formats without assuming cents", () => {
    expect(parseMajorUnits("1500", "XOF")).toBe(1500);
    expect(parseMajorUnits("1.234", "KWD")).toBe(1234);
    expect(parseMajorUnits("1.23", "XOF")).toBeNull();
    expect(currencyInputStep("XOF")).toBe("1");
    expect(formatMoney({ minorUnits: 1500, currency: "XOF" }, "fr-FR")).toContain("1\u202f500");
  });

  it("writes an amount back the way it is typed, and it parses back unchanged", () => {
    expect(majorUnitsInput({ minorUnits: 50000, currency: "XOF" })).toBe("50000");
    expect(majorUnitsInput({ minorUnits: 4930000, currency: "USD" })).toBe("49300.00");
    expect(majorUnitsInput({ minorUnits: 1234, currency: "KWD" })).toBe("1.234");
    expect(parseMajorUnits(majorUnitsInput({ minorUnits: 4930000, currency: "USD" }), "USD")).toBe(4930000);
  });
});

describe("convertMoney", () => {
  it("converts across currencies with different minor-unit scales", () => {
    expect(convertMoney({ minorUnits: 100, currency: "USD" }, "XOF", "600"))
      .toEqual({ minorUnits: 600, currency: "XOF" });
    expect(convertMoney({ minorUnits: 600, currency: "XOF" }, "USD", "600", true))
      .toEqual({ minorUnits: 100, currency: "USD" });
  });

  it("applies exact half-even rounding", () => {
    expect(convertMoney({ minorUnits: 1, currency: "XOF" }, "XOF", "1")).toEqual({ minorUnits: 1, currency: "XOF" });
    expect(convertMoney({ minorUnits: 1, currency: "USD" }, "XOF", "2.5"))
      .toEqual({ minorUnits: 0, currency: "XOF" });
    expect(convertMoney({ minorUnits: 3, currency: "USD" }, "XOF", "50"))
      .toEqual({ minorUnits: 2, currency: "XOF" });
  });

  it("rejects exponent notation and unsafe results", () => {
    expect(() => convertMoney({ minorUnits: 100, currency: "USD" }, "EUR", "1e2"))
      .toThrow("invalid rate string");
    expect(() => convertMoney({ minorUnits: Number.MAX_SAFE_INTEGER, currency: "USD" }, "KWD", "999999999"))
      .toThrow("overflow");
  });
});

describe("money on screen", () => {
  it("writes a negative with a true minus sign, and keeps the hyphen for files", () => {
    expect(formatMoney({ minorUnits: -18200, currency: "XOF" }, "fr")).toMatch(/^−/);
    expect(formatMoney({ minorUnits: -18200, currency: "XOF" }, "fr")).not.toContain("-");
    expect(formatMoneyPlain({ minorUnits: -18200, currency: "XOF" }, "fr")).toMatch(/^-/);
  });

  it("signs a flow the same way everywhere and leaves zero unsigned", () => {
    expect(formatSignedMoney({ minorUnits: 500, currency: "XOF" }, "fr")).toMatch(/^\+500/);
    expect(formatSignedMoney({ minorUnits: -500, currency: "XOF" }, "fr")).toMatch(/^−500/);
    expect(formatSignedMoney({ minorUnits: 0, currency: "XOF" }, "fr")).toMatch(/^0/);
  });

  it("hints an empty amount without decimals the currency does not have", () => {
    expect(amountPlaceholder("XOF", "fr")).toBe("0");
    expect(amountPlaceholder("EUR", "fr")).toBe("0,00");
    expect(amountPlaceholder("EUR", "en")).toBe("0.00");
  });

  it("labels a currency the way amounts print it", () => {
    expect(currencyLabel("XOF", "fr").replace(/\s/g, " ")).toBe("F CFA");
    expect(currencyLabel("EUR", "fr")).toBe("€");
  });
});

describe("moneyParts", () => {
  it("separates the number from its currency, in the order of the language", () => {
    const parts = moneyParts({ minorUnits: -300_000, currency: "XOF" }, "fr");
    expect(parts.number.replace(/\s/g, " ")).toBe("−300 000");
    expect(parts.currencyFirst).toBe(false);
    expect(moneyParts({ minorUnits: 1234, currency: "USD" }, "en")).toEqual({ number: "12.34", currency: "$", currencyFirst: true });
  });
});
