import { HERO, REPO, TRUST_STRIP } from "./content";
import { CtaLink, Pill } from "./primitives";

const STEPS = [
  "Understand ticket",
  "Classify severity",
  "Load customer",
  "Retrieve evidence",
  "Troubleshoot",
  "Plan resolution",
  "Risk check",
];

/** A coded illustration of the real ticket screen (CD-1002). Not a screenshot. */
function TicketMock() {
  return (
    <figure aria-labelledby="mock-caption" className="mx-auto w-full max-w-5xl">
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white text-left shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2">
          <span className="text-sm font-semibold text-slate-800">CD-1002 · Refund: charged for 8 seats, we only use 5</span>
          <Pill tone="gate">waiting on approval</Pill>
        </div>
        <div className="grid gap-px bg-slate-200 lg:grid-cols-3">
          <div className="bg-white p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Conversation</h3>
            <p className="mt-3 rounded-md bg-slate-50 p-3 text-sm text-slate-700">
              Our last invoice charged us for 8 seats but only 5 people actually use CloudDesk. Can we get a refund for
              the 3 unused seats?
            </p>
            <p className="mt-3 rounded-md border border-dashed border-slate-300 p-3 text-sm text-slate-600">
              Draft reply (editable): cites the seat-change and refund articles. Sent only by an agent.
            </p>
          </div>
          <div className="bg-white p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Customer</h3>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">Plan</dt>
                <dd className="font-medium text-slate-800">business</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Category</dt>
                <dd className="font-medium text-slate-800">billing</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Memory notes</dt>
                <dd className="font-medium text-slate-800">from past tickets</dd>
              </div>
            </dl>
            <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-slate-500">Evidence</h3>
            <ul className="mt-2 space-y-1 text-sm text-slate-700">
              <li>Seat changes and proration</li>
              <li>Refund policy</li>
            </ul>
          </div>
          <div className="bg-white p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Workflow</h3>
            <ol className="mt-3 space-y-1.5 text-sm">
              {STEPS.map((s, i) => (
                <li key={s} className="step flex items-center gap-2 text-slate-700" style={{ ["--i" as string]: i }}>
                  <span aria-hidden="true" className="inline-block h-2 w-2 rounded-full bg-emerald-600" />
                  {s}
                </li>
              ))}
              <li className="step flex items-center gap-2 font-medium text-amber-800" style={{ ["--i" as string]: STEPS.length }}>
                <span aria-hidden="true" className="gate-pulse inline-block h-2 w-2 rounded-full bg-amber-500" />
                Paused: human approval
              </li>
            </ol>
            <div className="mt-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <p className="font-medium">create_refund_request</p>
              <p className="mt-0.5">Not executed until an agent approves.</p>
              <div className="mt-2 flex gap-2" aria-hidden="true">
                <span className="rounded bg-emerald-700 px-2.5 py-1 text-xs font-medium text-white">Approve</span>
                <span className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700">
                  Reject
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <figcaption id="mock-caption" className="mt-3 text-center text-sm text-slate-500">
        Illustration of the ticket screen for the CD-1002 demo scenario. Not a screenshot.
      </figcaption>
    </figure>
  );
}

export function Hero() {
  return (
    <section aria-labelledby="hero-title" className="bg-white pb-16 pt-14 md:pb-24 md:pt-20">
      <div className="mx-auto max-w-6xl px-5">
        <div className="mx-auto max-w-3xl text-center">
          <p className="mb-4 inline-block rounded-full bg-brand-soft px-3 py-1 text-sm font-medium text-brand-dark">
            For support agents and support teams
          </p>
          <h1 id="hero-title" className="text-4xl font-bold leading-tight tracking-tight text-slate-900 md:text-6xl">
            {HERO.headline}
          </h1>
          <p className="mt-6 text-lg leading-relaxed text-slate-600">{HERO.sub}</p>
          <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
            <CtaLink href="/login">Try the demo</CtaLink>
            <CtaLink href={REPO} variant="secondary">
              View on GitHub
            </CtaLink>
          </div>
          <p className="mt-3 text-sm text-slate-500">The demo runs on your machine and needs no API key.</p>
        </div>

        <ul className="mx-auto mt-10 flex max-w-4xl flex-wrap justify-center gap-x-6 gap-y-2 text-sm font-medium text-slate-700">
          {TRUST_STRIP.map((t) => (
            <li key={t.label} className="flex items-center gap-2">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-brand" />
              {t.label}
            </li>
          ))}
        </ul>

        <div className="mt-12">
          <TicketMock />
        </div>
      </div>
    </section>
  );
}
