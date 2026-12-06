"use client";
import * as React from "react";
import { useAuth } from "@/components/auth";
import { ResourcePage, type FieldDef } from "@/components/resource-page";
import { Notice, PageHeader, Tabs } from "@/components/ui";

const opts = (...v: string[]) => v.map((x) => ({ value: x, label: x.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()) }));

const appointment: FieldDef[] = [
  { name: "title", label: "Title", required: true },
  { name: "kind", label: "Type", type: "select", required: true, options: opts("meeting", "visitor", "travel", "reservation", "other"), default: "meeting" },
  { name: "start_at", label: "Starts (Sri Lanka time)", type: "datetime", required: true },
  { name: "end_at", label: "Ends", type: "datetime", required: true },
  { name: "location", label: "Location", hideInTable: true },
  { name: "attendees", label: "Attendees / visitors", hideInTable: true },
  { name: "reminder_minutes", label: "Remind (min before)", type: "number", min: 0 },
  { name: "booking_status", label: "Booking", type: "select", required: true, options: opts("not_applicable", "prepared", "confirmed_by_provider"), default: "not_applicable", hint: "prepared = not yet booked with the provider" },
  { name: "status", label: "Status", type: "select", required: true, options: opts("confirmed", "cancelled"), default: "confirmed" },
  { name: "minutes_text", label: "Meeting minutes", type: "textarea", hideInTable: true },
];
const tasks: FieldDef[] = [
  { name: "title", label: "Task", required: true },
  { name: "due_at", label: "Due", type: "datetime" },
  { name: "remind_at", label: "Remind at", type: "datetime", hideInTable: true },
  { name: "priority", label: "Priority", type: "select", required: true, options: opts("low", "normal", "high"), default: "normal" },
  { name: "status", label: "Status", type: "select", required: true, options: opts("open", "done"), default: "open" },
  { name: "notes", label: "Notes", type: "textarea", hideInTable: true },
];
const contacts: FieldDef[] = [
  { name: "name", label: "Name", required: true }, { name: "organisation", label: "Organisation" },
  { name: "email", label: "Email", type: "email" }, { name: "phone", label: "Phone" },
  { name: "kind", label: "Type", type: "select", required: true, options: opts("general", "visitor", "seller", "advisor"), default: "general" },
  { name: "notes", label: "Notes", type: "textarea", hideInTable: true },
];
const notes: FieldDef[] = [{ name: "title", label: "Title", required: true }, { name: "body", label: "Note", type: "textarea", wide: true }];

export default function Secretary() {
  const { can } = useAuth();
  const [tab, setTab] = React.useState<"appointments" | "tasks" | "contacts" | "notes">("appointments");
  const w = can("schedule", "w");
  return (
    <>
      <PageHeader title="Private Secretary" description="Calendar, visitors, travel and reservation preparation, tasks, contacts and notes." />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: "appointments", label: "Calendar" }, { id: "tasks", label: "Tasks & reminders" }, { id: "contacts", label: "Contacts" }, { id: "notes", label: "Notes" }]} />
      {tab === "appointments" && <ResourcePage title="Appointments" path="/appointments" fields={appointment} canWrite={w} itemLabel="appointment" searchable
        notice={<Notice tone="neutral">Flights, hotels and restaurants are recorded as <b>prepared</b>. No booking is made unless a provider confirms it; mark it "confirmed by provider" yourself once it is.</Notice>} />}
      {tab === "tasks" && <ResourcePage title="Tasks" path="/tasks" fields={tasks} canWrite={w} itemLabel="task" />}
      {tab === "contacts" && <ResourcePage title="Contacts" path="/contacts" fields={contacts} canWrite={w} itemLabel="contact" />}
      {tab === "notes" && <ResourcePage title="Notes" path="/notes" fields={notes} canWrite={w} itemLabel="note" />}
    </>
  );
}
