"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ApiError, api } from "@/lib/api";
import { useAsync, useDebounced } from "@/lib/hooks";
import { canAct } from "@/lib/format";
import type { Customer } from "@/lib/types";
import { useAuth } from "@/components/layout/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Card, PageHeader } from "@/components/ui/Card";

const CHANNELS = ["web", "email", "chat", "api"] as const;
const INPUT = "mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm";

/** Agents raise a ticket on behalf of a customer; the workflow is started separately from the ticket page. */
export default function NewTicketPage() {
  const router = useRouter();
  const { user } = useAuth();
  const allowed = canAct(user.role);
  const [search, setSearch] = useState("");
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [channel, setChannel] = useState<(typeof CHANNELS)[number]>("web");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const q = useDebounced(search);
  const matches = useAsync(() => api.customers({ search: q, page_size: 5 }), [q]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!customer) {
      setError("Choose a customer first.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const ticket = await api.createTicket({ customer_id: customer.id, subject, body, channel });
      router.push(`/tickets/${ticket.ticket_number}`);
    } catch (err) {
      setBusy(false);
      setError(err instanceof ApiError ? err.detail : "Could not create the ticket. Try again.");
    }
  }

  return (
    <>
      <PageHeader title="New ticket" subtitle="Raise a ticket on behalf of a customer. Run the AI workflow from the ticket page." />
      {!allowed && (
        <p role="status" className="mb-4 rounded bg-amber-50 p-2 text-sm text-amber-800">
          Your role is read-only. Ask an admin for the agent role to create tickets.
        </p>
      )}
      <form onSubmit={submit} className="max-w-2xl space-y-5">
        <Card title="Customer">
          {customer ? (
            <p className="text-sm">
              {customer.name} ({customer.email}, {customer.company}){" "}
              <button type="button" className="ml-2 underline" onClick={() => setCustomer(null)}>
                Change
              </button>
            </p>
          ) : (
            <div>
              <label className="block text-sm text-slate-700">
                Find a customer
                <input
                  className={INPUT}
                  placeholder="Name, email or company"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </label>
              <ul className="mt-2 divide-y divide-slate-100 text-sm">
                {matches.data?.items.map((c) => (
                  <li key={c.id}>
                    <button type="button" className="w-full py-1.5 text-left hover:bg-slate-50" onClick={() => setCustomer(c)}>
                      {c.name} <span className="text-slate-500">({c.email}, {c.company})</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
        <Card title="Ticket">
          <div className="space-y-3">
            <label className="block text-sm text-slate-700">
              Subject
              <input className={INPUT} required maxLength={500} value={subject} onChange={(e) => setSubject(e.target.value)} />
            </label>
            <label className="block text-sm text-slate-700">
              Description
              <textarea className={INPUT} required rows={6} maxLength={20000} value={body} onChange={(e) => setBody(e.target.value)} />
            </label>
            <label className="block text-sm text-slate-700">
              Channel
              <select className={INPUT} value={channel} onChange={(e) => setChannel(e.target.value as (typeof CHANNELS)[number])}>
                {CHANNELS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </Card>
        {error && (
          <p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-800">
            {error}
          </p>
        )}
        <div className="flex gap-3">
          <Button type="submit" disabled={!allowed || busy}>
            Create ticket
          </Button>
          <Link href="/tickets" className="self-center text-sm underline">
            Cancel
          </Link>
        </div>
      </form>
    </>
  );
}
