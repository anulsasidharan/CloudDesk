import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type CtaVariant = "primary" | "secondary" | "tertiary" | "inverse";

const CTA_STYLES: Record<CtaVariant, string> = {
  primary: "bg-brand px-5 py-3 text-white hover:bg-brand-dark",
  secondary: "border border-slate-300 bg-white px-5 py-3 text-slate-900 hover:bg-slate-50",
  tertiary: "px-1 py-2 text-brand hover:text-brand-dark underline-offset-4 hover:underline",
  inverse: "bg-white px-5 py-3 text-slate-900 hover:bg-slate-100",
};

/** One CTA component: internal links use next/link, external ones open safely. */
export function CtaLink({
  href,
  variant = "primary",
  children,
  className,
}: {
  href: string;
  variant?: CtaVariant;
  children: ReactNode;
  className?: string;
}) {
  const classes = cn(
    "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md text-sm font-semibold transition-colors",
    CTA_STYLES[variant],
    className,
  );
  const arrow = variant === "tertiary" ? <span aria-hidden="true">→</span> : null;
  if (/^https?:\/\//.test(href)) {
    return (
      <a href={href} className={classes} target="_blank" rel="noopener noreferrer">
        {children}
        {arrow}
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    );
  }
  return (
    <Link href={href} className={classes}>
      {children}
      {arrow}
    </Link>
  );
}

type Tone = "white" | "light" | "dark";

const TONES: Record<Tone, string> = {
  white: "bg-white text-slate-900",
  light: "bg-slate-50 text-slate-900",
  dark: "bg-slate-900 text-white",
};

export function Section({
  id,
  eyebrow,
  title,
  intro,
  tone = "white",
  children,
}: {
  id: string;
  eyebrow?: string;
  title: string;
  intro?: ReactNode;
  tone?: Tone;
  children: ReactNode;
}) {
  const dark = tone === "dark";
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={cn("section-auto py-16 md:py-24", TONES[tone])}>
      <div className="mx-auto max-w-6xl px-5">
        {eyebrow && (
          <p className={cn("mb-3 text-sm font-semibold uppercase tracking-wide", dark ? "text-blue-300" : "text-brand")}>
            {eyebrow}
          </p>
        )}
        <h2 id={`${id}-title`} className="max-w-3xl text-3xl font-bold leading-tight tracking-tight md:text-4xl">
          {title}
        </h2>
        {intro && (
          <p className={cn("mt-4 max-w-3xl text-lg leading-relaxed", dark ? "text-slate-300" : "text-slate-600")}>
            {intro}
          </p>
        )}
        <div className="mt-10">{children}</div>
      </div>
    </section>
  );
}

export function Pill({
  tone = "neutral",
  children,
}: {
  tone?: "neutral" | "ok" | "gate" | "stop" | "brand";
  children: ReactNode;
}) {
  const tones = {
    neutral: "bg-slate-100 text-slate-700",
    ok: "bg-emerald-50 text-emerald-800",
    gate: "bg-amber-50 text-amber-800",
    stop: "bg-red-50 text-red-800",
    brand: "bg-brand-soft text-brand-dark",
  };
  return <span className={cn("inline-block rounded-full px-2.5 py-0.5 text-xs font-medium", tones[tone])}>{children}</span>;
}

export function CodeBlock({ label, children }: { label: string; children: string }) {
  return (
    <figure>
      <figcaption className="mb-2 text-sm font-medium text-slate-300">{label}</figcaption>
      <pre
        tabIndex={0}
        className="overflow-x-auto rounded-lg border border-slate-700 bg-slate-950 p-4 text-sm leading-relaxed text-slate-100"
      >
        <code>{children}</code>
      </pre>
    </figure>
  );
}
