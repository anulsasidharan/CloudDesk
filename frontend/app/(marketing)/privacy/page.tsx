import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy", description: "Privacy notice for the CloudDesk demo site." };

export default function PrivacyPage() {
  return (
    <article className="mx-auto max-w-3xl px-5 py-16">
      <h1 className="text-3xl font-bold text-slate-900">Privacy</h1>
      <p className="mt-2 text-sm text-slate-500">A short notice for a demo project. Not legal advice.</p>
      <div className="mt-8 space-y-4 leading-relaxed text-slate-700">
        <p>
          CloudDesk is a demo and reference platform. All company, customer and ticket data in it is fictional sample
          data.
        </p>
        <p>
          This landing page sets no cookies, runs no analytics and loads no third-party scripts or fonts. It does not
          collect personal information.
        </p>
        <p>
          If you run the console locally and sign in as a demo user, a session token is kept in your own
          browser&apos;s local storage so the console can call the API. It is not sent anywhere else.
        </p>
        <p>
          Questions can be raised through the issues page of the project repository. This text will be replaced if
          CloudDesk is ever offered as a real service.
        </p>
      </div>
    </article>
  );
}
