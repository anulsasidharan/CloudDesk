import Link from "next/link";
import { NAV_LINKS } from "./content";
import { MobileMenu } from "./MobileMenu";
import { CtaLink } from "./primitives";

export function Wordmark() {
  return (
    <Link href="/" className="flex items-center gap-2 text-lg font-bold text-slate-900" aria-label="CloudDesk home">
      <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
        <rect width="28" height="28" rx="7" fill="#2f5bea" />
        <path d="M8 15.5l4 4 8-9" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      CloudDesk
    </Link>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Wordmark />
        <nav aria-label="Primary" className="hidden items-center gap-6 lg:flex">
          {NAV_LINKS.map((l) => (
            <a key={l.href} href={l.href} className="text-sm font-medium text-slate-700 hover:text-brand">
              {l.label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <CtaLink href="/login" className="hidden sm:inline-flex !py-2">
            Try the demo
          </CtaLink>
          <MobileMenu links={NAV_LINKS} />
        </div>
      </div>
    </header>
  );
}
