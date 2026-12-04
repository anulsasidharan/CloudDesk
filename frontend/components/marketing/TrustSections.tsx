import {
  API_EXAMPLE,
  API_GROUPS,
  ARCH_TIERS,
  DELIVERY,
  DOCS,
  QUALITY,
  QUICKSTART,
  REPO,
  SAFETY,
  SCENARIOS,
  SCENARIO_GROUPS,
  STACK,
  STATUS,
} from "./content";
import { CodeBlock, CtaLink, Pill, Section } from "./primitives";

export function Safety() {
  return (
    <Section
      id="safety"
      eyebrow="Safety and control"
      title="The model never has the last word on money, accounts or policy"
      intro="CloudDesk puts rules and a human gate outside the model. These behaviours are written into the design and checked by the project's tests."
      tone="dark"
    >
      <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {SAFETY.map((s) => (
          <li key={s.title} className="rounded-xl border border-slate-700 bg-slate-800 p-5">
            <h3 className="font-semibold text-white">{s.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">{s.body}</p>
            <p className="mt-3 text-xs text-slate-400">Where: {s.proof}</p>
          </li>
        ))}
      </ul>
      <div className="mt-8">
        <CtaLink href="#scenarios" variant="inverse">
          See a prompt injection get contained
        </CtaLink>
      </div>
    </Section>
  );
}

export function Scenarios() {
  return (
    <Section
      id="scenarios"
      eyebrow="Demo scenarios"
      title="Thirteen demo tickets exercise each route"
      intro="These are scenarios from the demo dataset for a fictional company, not customer stories. Each one can be run from the terminal."
    >
      <div className="space-y-10">
        {SCENARIO_GROUPS.map((g) => {
          const items = SCENARIOS.filter((s) => s.group === g);
          const tone = g === "Held for approval" ? "gate" : g === "Escalated by policy" ? "stop" : g === "Adversarial input" ? "brand" : "ok";
          return (
            <div key={g}>
              <h3 className="mb-4 flex items-center gap-2 text-lg font-semibold text-slate-900">
                {g} <Pill tone={tone}>{items.length}</Pill>
              </h3>
              <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {items.map((s) => (
                  <li key={s.id} className="flex flex-col rounded-xl border border-slate-200 bg-white p-5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-sm font-semibold text-brand">{s.id}</span>
                      <Pill>Demo scenario</Pill>
                    </div>
                    <h4 className="mt-2 font-medium text-slate-900">{s.subject}</h4>
                    <p className="mt-1 text-xs text-slate-500">
                      {s.category} · {s.plan} plan
                    </p>
                    <p className="mt-3 flex-1 text-sm leading-relaxed text-slate-600">{s.outcome}</p>
                    <p className="mt-4 rounded bg-slate-100 px-2 py-1.5 font-mono text-xs text-slate-700">
                      make demo TICKET={s.id}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      <p className="mt-8 text-sm text-slate-500">
        Four more demo tickets (CD-1006, CD-1007, CD-1008, CD-1010) are in the dataset. CD-1006 (data loss) is escalated to a data_integrity team.
      </p>
    </Section>
  );
}

export function Developers() {
  return (
    <Section
      id="developers"
      eyebrow="For developers"
      title="A normal web app with a LangGraph workflow inside"
      intro="Three tiers, typed contracts, and providers you can swap by configuration."
      tone="dark"
    >
      <div className="grid gap-10 lg:grid-cols-2">
        <div>
          <figure aria-labelledby="arch-caption">
            <ol className="space-y-3">
              {ARCH_TIERS.map((t, i) => (
                <li key={t.name} className="rounded-xl border border-slate-700 bg-slate-800 p-4">
                  <p className="text-sm font-semibold text-white">
                    {i + 1}. {t.name}
                  </p>
                  <p className="mt-1 text-sm text-slate-300">{t.detail}</p>
                </li>
              ))}
            </ol>
            <figcaption id="arch-caption" className="mt-2 text-sm text-slate-400">
              Browser to console to API to data stores.
            </figcaption>
          </figure>
          <ul className="mt-6 flex flex-wrap gap-2" aria-label="Stack">
            {STACK.map((s) => (
              <li key={s} className="rounded-full border border-slate-600 px-3 py-1 text-sm text-slate-200">
                {s}
              </li>
            ))}
          </ul>
          <p className="mt-6 text-sm text-slate-300">
            Route groups: {API_GROUPS.map((g, i) => (<span key={g}><code className="text-slate-100">{g}</code>{i < API_GROUPS.length - 1 ? ", " : ""}</span>))}.
            The API contract is the source of truth for routes and types.
          </p>
        </div>
        <div className="space-y-6">
          <CodeBlock label="Run to approval over the API">{API_EXAMPLE}</CodeBlock>
          <CodeBlock label="Run it locally">{QUICKSTART}</CodeBlock>
        </div>
      </div>
      <div className="mt-10 flex flex-wrap gap-3">
        <CtaLink href={`${DOCS}/API_CONTRACT.md`} variant="inverse">
          Read the API contract
        </CtaLink>
        <CtaLink href={REPO} variant="inverse">
          View on GitHub
        </CtaLink>
      </div>
    </Section>
  );
}

export function Delivery() {
  return (
    <Section
      id="deploy"
      eyebrow="Delivery and quality"
      title="Built to be checked, and honest about what has not been done"
    >
      <div className="grid gap-10 lg:grid-cols-2">
        <div>
          <h3 className="text-lg font-semibold text-slate-900">Deployment status</h3>
          <ul className="mt-4 space-y-3">
            {DELIVERY.map((d) => (
              <li key={d.item} className="rounded-xl border border-slate-200 p-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="font-medium text-slate-900">{d.item}</p>
                  <Pill tone={d.state === "None" || d.state.includes("not") ? "gate" : "neutral"}>{d.state}</Pill>
                </div>
                <p className="mt-1 text-sm text-slate-600">{d.note}</p>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="text-lg font-semibold text-slate-900">Quality gates in the evaluation suite</h3>
          <p className="mt-2 text-sm text-slate-600">{QUALITY.intro}</p>
          <table className="mt-4 w-full border-collapse text-left text-sm">
            <caption className="sr-only">Evaluation thresholds that fail the build</caption>
            <thead>
              <tr className="border-b border-slate-200">
                <th scope="col" className="py-2 font-semibold text-slate-900">Metric</th>
                <th scope="col" className="py-2 font-semibold text-slate-900">Threshold</th>
              </tr>
            </thead>
            <tbody>
              {QUALITY.gates.map((g) => (
                <tr key={g.metric} className="border-b border-slate-100">
                  <th scope="row" className="py-2 font-normal text-slate-700">{g.metric}</th>
                  <td className="py-2 font-mono text-slate-900">{g.threshold}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-4 text-sm text-slate-600">{QUALITY.tests}</p>
        </div>
      </div>
    </Section>
  );
}

export function ProjectStatus() {
  return (
    <Section
      id="status"
      eyebrow="Project status"
      title="Where the project is today"
      intro={`${STATUS.asOf}. CloudDesk is a demo and reference build, so there are no customers or case studies to show. This is what exists and what does not.`}
      tone="light"
    >
      <div className="grid gap-6 md:grid-cols-2">
        <div className="rounded-xl border border-emerald-200 bg-white p-5">
          <h3 className="font-semibold text-emerald-800">Built and validated locally</h3>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-700">
            {STATUS.done.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-amber-200 bg-white p-5">
          <h3 className="font-semibold text-amber-800">Not done</h3>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-700">
            {STATUS.notDone.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </div>
      </div>
      {/* Future: add real testimonials here only when real ones exist. Do not add placeholders. */}
    </Section>
  );
}
