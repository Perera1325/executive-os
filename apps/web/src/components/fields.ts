import type { FieldDef } from "./resource-page";

export const quoteFields = (kind?: string): FieldDef[] => [
  { name: "kind", label: "Kind", type: "select", required: true, default: kind ?? "stock", options: [{ value: "index", label: "Index (ASPI, S&P SL20)" }, { value: "stock", label: "Stock" }, { value: "unit_trust_nav", label: "Unit trust NAV" }] },
  { name: "symbol", label: "Symbol / fund", required: true },
  { name: "price", label: "Price / value / NAV", type: "number", required: true, step: "0.0001", min: 0 },
  { name: "sell_price", label: "Sell price (unit trusts)", type: "number", step: "0.0001", hideInTable: true },
  { name: "change_pct", label: "Change %", type: "number", step: "0.01" },
  { name: "volume", label: "Volume", type: "number", hideInTable: true }, { name: "turnover", label: "Turnover (LKR)", type: "money", hideInTable: true },
  { name: "as_of", label: "As of (Sri Lanka time)", type: "datetime", required: true },
  { name: "data_mode", label: "Data mode", type: "select", required: true, default: "manual", options: ["manual", "delayed", "historical", "simulated"].map((v) => ({ value: v, label: v })), hint: "how you obtained it" },
  { name: "source", label: "Source", hint: "e.g. cse.lk page, broker screen" },
];
