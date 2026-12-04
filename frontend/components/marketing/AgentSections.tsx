import { AGENTS, FEATURES, GRAPH, REQUEST_FLOW } from "./content";
import { CtaLink, Pill, Section } from "./primitives";

export function Agents() {
  return (
    <Section
      id="agents"
      eyebrow="Meet the agents"
      title="Six specialists, each with a narrow job and a short list of tools"
      intro="A LangGraph workflow runs them in order. Every agent returns a structured result, not free text."
    >
      <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {AGENTS.map((a) => (
          <li key={a.name} className="flex flex-col rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-brand">{a.role}</p>
            <h3 className="mt-1 text-lg font-semibold text-slate-900">{a.name}</h3>
            <dl className="mt-3 space-y-2 text-sm">
              <div>
                <dt className="font-medium text-slate-900">Reads</dt>
                <dd className="text-slate-600">{a.reads}</dd>
              </div>
              <div>
                <dt className="font-medium text-slate-900">Produces</dt>
                <dd className="text-slate-600">{a.produces}</dd>
              </div>
            </dl>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {a.tools.length === 0 ? <Pill>no tools</Pill> : a.tools.map((t) => <Pill key={t} tone="brand">{t}</Pill>)}
            </div>
          </li>
        ))}
      </ul>

      <h3 className="mt-14 text-xl font-semibold text-slate-900">What the agent sees on the ticket screen</h3>
      <ul className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f) => (
          <li key={f.title} className="rounded-xl bg-slate-50 p-5">
            <h4 className="font-semibold text-slate-900">{f.title}</h4>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{f.body}</p>
            <div className="mt-3">
              <CtaLink href={f.href} variant="tertiary">
                {f.cta}
              </CtaLink>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

const TONE = {
  stop: "border-red-200 bg-red-50 text-red-900",
  gate: "border-amber-200 bg-amber-50 text-amber-900",
  ok: "border-emerald-200 bg-emerald-50 text-emerald-900",
} as const;

export function HowItWorks() {
  return (
    <Section
      id="how"
      eyebrow="How it works"
      title="Three routes out of every run: escalate, wait for a human, or execute"
      intro="After the plan is made, a risk check decides the route. High risk means an approval-required action, a policy match, critical severity, detected injection or a failed output check."
      tone="light"
    >
      <div className="grid gap-10 lg:grid-cols-2">
        <figure aria-labelledby="graph-caption">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <ol className="space-y-1.5 font-mono text-sm text-slate-700">
              {GRAPH.chain.map((n) => (
                <li key={n} className="flex items-center gap-2">
                  <span aria-hidden="true" className="text-slate-400">↓</span>
                  {n}
                </li>
              ))}
            </ol>
            <ul className="mt-4 grid gap-3 sm:grid-cols-3">
              {GRAPH.branches.map((b) => (
                <li key={b.node} className={`rounded-lg border p-3 ${TONE[b.tone]}`}>
                  <p className="text-xs font-semibold uppercase tracking-wide">{b.title}</p>
                  <p className="mt-1 font-mono text-sm font-medium">{b.node}</p>
                  <p className="mt-1 text-xs leading-relaxed">{b.body}</p>
                </li>
              ))}
            </ul>
            <ol className="mt-4 space-y-1.5 font-mono text-sm text-slate-700">
              {GRAPH.tail.map((n) => (
                <li key={n} className="flex items-center gap-2">
                  <span aria-hidden="true" className="text-slate-400">↓</span>
                  {n}
                </li>
              ))}
            </ol>
          </div>
          <figcaption id="graph-caption" className="mt-2 text-sm text-slate-500">
            The workflow graph. Node names match what the console shows.
          </figcaption>
        </figure>

        <div>
          <h3 className="text-lg font-semibold text-slate-900">A refund, end to end</h3>
          <ol className="mt-4 space-y-4">
            {REQUEST_FLOW.map((s, i) => (
              <li key={s} className="flex gap-3">
                <span
                  aria-hidden="true"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-semibold text-white"
                >
                  {i + 1}
                </span>
                <p className="text-slate-700">{s}</p>
              </li>
            ))}
          </ol>
          <div className="mt-8 flex flex-wrap gap-3">
            <CtaLink href="/login">Run the demo</CtaLink>
            <CtaLink href="https://github.com/anulsasidharan/CloudDesk/blob/development/docs/ARCHITECTURE.md" variant="secondary">
              Read the architecture
            </CtaLink>
          </div>
        </div>
      </div>
    </Section>
  );
}
