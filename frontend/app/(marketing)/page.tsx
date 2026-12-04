import type { Metadata } from "next";
import { LandingSections } from "./sections";
import { SITE_URL } from "@/lib/site";

const TITLE = "CloudDesk: AI-assisted support resolution with human approval";
const DESCRIPTION =
  "CloudDesk investigates each support ticket, cites its evidence, applies policy rules, and pauses for a human to approve refunds and account changes. A demo and reference build.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: SITE_URL, type: "website", siteName: "CloudDesk" },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

// Accurate fields only: no ratings, offers or reviews (CloudDesk has none).
const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "SoftwareApplication",
      name: "CloudDesk",
      applicationCategory: "BusinessApplication",
      description: DESCRIPTION,
      url: SITE_URL,
    },
    {
      "@type": "Organization",
      name: "CloudDesk",
      url: SITE_URL,
      sameAs: ["https://github.com/anulsasidharan/CloudDesk"],
    },
  ],
};

export default function LandingPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <LandingSections />
    </>
  );
}
