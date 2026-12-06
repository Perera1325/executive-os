import { describe, expect, it } from "vitest";
import { fromColomboInput, fmtDate, money, toColomboInput } from "./format";
import { translate } from "./i18n";

describe("format", () => {
  it("formats LKR and handles missing values", () => {
    expect(money(1234567.5)).toContain("1,234,567.50");
    expect(money(null)).toBe("—");
  });
  it("round-trips Sri Lanka time for datetime-local inputs", () => {
    const iso = fromColomboInput("2026-12-07T10:00");
    expect(iso).toBe("2026-12-07T10:00:00+05:30");
    expect(toColomboInput(iso)).toBe("2026-12-07T10:00");
    expect(toColomboInput("2026-12-07T04:30:00Z")).toBe("2026-12-07T10:00");
  });
  it("formats plain dates in Sri Lanka time without day shift", () => {
    expect(fmtDate("2026-12-31")).toBe("31 Dec 2026");
  });
});

describe("i18n", () => {
  it("serves Sinhala and Tamil and falls back to English", () => {
    expect(translate("si", "nav.tax")).not.toBe(translate("en", "nav.tax"));
    expect(translate("ta", "nav.tax")).not.toBe(translate("en", "nav.tax"));
    expect(translate("si", "missing.key")).toBe("missing.key");
  });
});
