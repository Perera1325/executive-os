"use client";
import * as React from "react";
import { useAuth } from "@/components/auth";
import { ResourcePage, type FieldDef } from "@/components/resource-page";
import { Notice, PageHeader, Tabs } from "@/components/ui";
import { fmtDate, daysUntil } from "@/lib/format";
import { Badge } from "@/components/ui";

const fields: FieldDef[] = [
  { name: "category", label: "Type", type: "select", required: true, default: "real_estate", options: ["real_estate", "vehicle", "business_ownership", "other", "bank_account"].map((v) => ({ value: v, label: v.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()) })) },
  { name: "name", label: "Property / vehicle", required: true },
  { name: "value", label: "Current value", type: "money", required: true },
  { name: "currency", label: "Currency", type: "select", required: true, default: "LKR", options: [{ value: "LKR", label: "LKR" }, { value: "USD", label: "USD" }] },
  { name: "monthly_rental_income", label: "Monthly rental income", type: "money" },
  { name: "insurance_expiry", label: "Insurance expires", type: "date", render: (v) => v ? <span className="flex items-center gap-2">{fmtDate(v)}{daysUntil(v) <= 60 && <Badge tone={daysUntil(v) < 0 ? "neg" : "warn"}>{daysUntil(v) < 0 ? "expired" : `${daysUntil(v)}d`}</Badge>}</span> : "—" },
  { name: "next_maintenance_on", label: "Next maintenance", type: "date" },
  { name: "as_of", label: "Valued on", type: "date", hideInTable: true },
  { name: "notes", label: "Notes (title deed ref, lease terms)", type: "textarea", hideInTable: true },
];
const valuation: FieldDef[] = [
  { name: "asset_id", label: "Asset", type: "ref", refPath: "/assets", refLabel: "name", required: true },
  { name: "value", label: "Value", type: "money", required: true }, { name: "as_of", label: "As of", type: "date", required: true },
];

export default function Properties() {
  const { can } = useAuth();
  const w = can("wealth", "w");
  const [tab, setTab] = React.useState<"assets" | "valuations">("assets");
  return (
    <>
      <PageHeader title="Property & Asset Management" description="Land, buildings and vehicles with rental income, insurance and maintenance reminders. Land and lease documents live in the Document Vault." />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: "assets", label: "Portfolio" }, { id: "valuations", label: "Valuation history" }]} />
      {tab === "assets" && <ResourcePage title="Properties and assets" path="/assets" fields={fields} canWrite={w} itemLabel="asset" initial={{ category: "real_estate" }}
        notice={<Notice tone="neutral">Insurance and maintenance dates appear as reminders on your dashboard 60 days ahead.</Notice>} />}
      {tab === "valuations" && <ResourcePage title="Valuation history" path="/asset-valuations" fields={valuation} canWrite={w} itemLabel="valuation" searchable={false} />}
    </>
  );
}
