import Link from "next/link";
import { DOCS, ISSUES, NAV_LINKS, REPO, TEAM } from "./content";
import { Wordmark } from "./SiteHeader";

const linkClass = "text-sm text-slate-300 hover:text-white";

export function SiteFooter() {
  return (
    <footer className="bg-slate-900 text-slate-300">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 md:grid-cols-4">
        <div className="md:col-span-1">
          <div className="[&_a]:text-white">
            <Wordmark />
          </div>
          <p className="mt-4 text-sm leading-relaxed">
            An autonomous support-resolution platform for a fictional SaaS company. A demo and reference build.
          </p>
        </div>

        <nav aria-label="Product">
          <h2 className="text-sm font-semibold text-white">Product</h2>
          <ul className="mt-4 space-y-2">
            {NAV_LINKS.map((l) => (
              <li key={l.href}>
                <a href={l.href} className={linkClass}>
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Resources">
          <h2 className="text-sm font-semibold text-white">Resources</h2>
          <ul className="mt-4 space-y-2">
            <li>
              <a href={`${DOCS}/API_CONTRACT.md`} className={linkClass} target="_blank" rel="noopener noreferrer">
                API contract
              </a>
            </li>
            <li>
              <a href={`${DOCS}/ARCHITECTURE.md`} className={linkClass} target="_blank" rel="noopener noreferrer">
                Architecture
              </a>
            </li>
            <li>
              <a href={REPO} className={linkClass} target="_blank" rel="noopener noreferrer">
                GitHub
              </a>
            </li>
            <li>
              <a href={ISSUES} className={linkClass} target="_blank" rel="noopener noreferrer">
                Contact
              </a>
            </li>
            <li>
              <Link href="/privacy" className={linkClass}>
                Privacy
              </Link>
            </li>
            <li>
              <Link href="/terms" className={linkClass}>
                Terms
              </Link>
            </li>
          </ul>
        </nav>

        <div>
          <h2 className="text-sm font-semibold text-white">Team</h2>
          <ul className="mt-4 space-y-2 text-sm">
            {TEAM.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </div>
      </div>
      <div className="border-t border-slate-800">
        <p className="mx-auto max-w-6xl px-5 py-6 text-xs text-slate-400">
          © {new Date().getFullYear()} CloudDesk team. CloudDesk is a demo platform with fictional company data. No real
          customer data, emails or payments are processed.
        </p>
      </div>
    </footer>
  );
}
