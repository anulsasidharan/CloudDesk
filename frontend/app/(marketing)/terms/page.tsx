import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms", description: "Terms for using the CloudDesk demo." };

export default function TermsPage() {
  return (
    <article className="mx-auto max-w-3xl px-5 py-16">
      <h1 className="text-3xl font-bold text-slate-900">Terms</h1>
      <p className="mt-2 text-sm text-slate-500">A short notice for a demo project. Not legal advice.</p>
      <div className="mt-8 space-y-4 leading-relaxed text-slate-700">
        <p>
          CloudDesk is provided as a demo and reference build, as is, without warranty of any kind. It is not a hosted
          service and is not intended for production use.
        </p>
        <p>
          All integrations are mocks. No real email is sent, no real refund is issued and no real account is changed.
        </p>
        <p>
          Do not enter real customer data or real secrets into a demo instance.
        </p>
        <p>These terms will be replaced if CloudDesk is ever offered as a real service.</p>
      </div>
    </article>
  );
}
