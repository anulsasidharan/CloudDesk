import { ACCESS, FAQ, ISSUES, REPO } from "./content";
import { CtaLink, Section } from "./primitives";

export function GetAccess() {
  return (
    <Section
      id="access"
      eyebrow="Get access"
      title="Run it yourself in a few minutes"
      intro="There is no hosted service or pricing. CloudDesk runs locally, offline, with demo data."
    >
      <ul className="grid gap-4 md:grid-cols-3">
        {ACCESS.map((a, i) => (
          <li key={a.title} className="flex flex-col rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="text-lg font-semibold text-slate-900">{a.title}</h3>
            <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600">{a.body}</p>
            <div className="mt-5">
              <CtaLink href={a.href} variant={i === 1 ? "primary" : "secondary"}>
                {a.cta}
              </CtaLink>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function Faq() {
  return (
    <Section id="faq" eyebrow="FAQ" title="Questions people ask first" tone="light">
      <div className="max-w-3xl divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
        {FAQ.map((f) => (
          <details key={f.q} className="group p-5">
            <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-4 font-medium text-slate-900">
              {f.q}
              <span aria-hidden="true" className="text-slate-400 transition-transform group-open:rotate-45">
                +
              </span>
            </summary>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{f.a}</p>
          </details>
        ))}
      </div>
      <div className="mt-8">
        <CtaLink href={ISSUES} variant="tertiary">
          Still have questions? Contact the team
        </CtaLink>
      </div>
    </Section>
  );
}

export function FinalCta() {
  return (
    <Section
      id="start"
      title="Stop investigating the same ticket five different ways"
      intro="See a refund pause for approval, a breach report escalate on its own, and an injected instruction stay inert."
      tone="dark"
    >
      <div className="flex flex-wrap gap-3">
        <CtaLink href="/login" variant="inverse">
          Try the demo
        </CtaLink>
        <CtaLink href={REPO} variant="inverse">
          View on GitHub
        </CtaLink>
        <CtaLink href={ISSUES} variant="inverse">
          Contact the team
        </CtaLink>
      </div>
      <p className="mt-6 font-mono text-sm text-slate-300">Next steps: make setup, then make demo.</p>
    </Section>
  );
}
