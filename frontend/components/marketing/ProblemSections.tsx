import { APPROACHES, DIFFERENTIATORS, PAIN_POINTS, PIPELINE } from "./content";
import { CtaLink, Section } from "./primitives";

const TABS = ["Customer record", "Plan and billing", "Help articles", "Status page", "Past tickets"];

export function Problem() {
  return (
    <Section
      id="problem"
      eyebrow="The problem"
      title="Every ticket needs the same investigation before anyone can reply"
      intro="Who is this customer, what plan are they on, what do the docs say, is something already broken, and is this a case that must go to a specialist team? Agents answer those questions by hand, ticket after ticket."
      tone="light"
    >
      <div className="grid gap-8 lg:grid-cols-5">
        <div className="lg:col-span-2" aria-hidden="true">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">One ticket, five places to look</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {TABS.map((t) => (
                <span key={t} className="rounded-t-md border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs text-slate-700">
                  {t}
                </span>
              ))}
            </div>
            <p className="mt-4 rounded-md bg-slate-50 p-3 text-sm text-slate-500">Reply goes here, after the tabs.</p>
          </div>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2 lg:col-span-3">
          {PAIN_POINTS.map((p) => (
            <li key={p.title} className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="font-semibold text-slate-900">{p.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{p.body}</p>
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-8">
        <CtaLink href="#solution" variant="tertiary">
          See how CloudDesk solves this
        </CtaLink>
      </div>
    </Section>
  );
}

function Cell({ v }: { v: boolean | "partial" }) {
  if (v === true) return <span className="font-semibold text-emerald-700">Yes<span className="sr-only"> (supported)</span></span>;
  if (v === "partial") return <span className="text-amber-700">Partly</span>;
  return <span className="text-slate-500">No</span>;
}

export function Approaches() {
  return (
    <Section
      id="approaches"
      eyebrow="Why existing approaches fall short"
      title="Chatbots guess, autonomous bots act alone, routers don't investigate"
      tone="white"
    >
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[720px] border-collapse text-left text-sm">
          <caption className="sr-only">Comparison of support automation approaches</caption>
          <thead className="bg-slate-50">
            <tr>
              <th scope="col" className="p-3 font-semibold text-slate-900">
                Capability
              </th>
              {APPROACHES.columns.map((c, i) => (
                <th
                  key={c}
                  scope="col"
                  className={`p-3 font-semibold ${i === APPROACHES.columns.length - 1 ? "bg-brand-soft text-brand-dark" : "text-slate-900"}`}
                >
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {APPROACHES.rows.map((r) => (
              <tr key={r.label} className="border-t border-slate-200">
                <th scope="row" className="p-3 font-medium text-slate-800">
                  {r.label}
                </th>
                {r.values.map((v, i) => (
                  <td key={i} className={`p-3 ${i === r.values.length - 1 ? "bg-brand-soft/50" : ""}`}>
                    <Cell v={v} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-slate-500">{APPROACHES.note}</p>
    </Section>
  );
}

export function Solution() {
  return (
    <Section
      id="solution"
      eyebrow="The solution"
      title="CloudDesk investigates like a senior agent, then lets a human decide"
      intro="Every ticket goes through the same ten stages. The agent sees each one, with the evidence behind it."
      tone="light"
    >
      <ol className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {PIPELINE.map((s, i) => (
          <li key={s} className="rounded-lg border border-slate-200 bg-white p-3">
            <span className="text-xs font-semibold text-brand">{String(i + 1).padStart(2, "0")}</span>
            <p className="mt-1 font-medium text-slate-900">{s}</p>
          </li>
        ))}
      </ol>
      <ul className="mt-10 grid gap-4 md:grid-cols-2">
        {DIFFERENTIATORS.map((d) => (
          <li key={d.title} className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="font-semibold text-slate-900">{d.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{d.body}</p>
          </li>
        ))}
      </ul>
      <div className="mt-8">
        <CtaLink href="#agents" variant="tertiary">
          Explore the agents
        </CtaLink>
      </div>
    </Section>
  );
}
