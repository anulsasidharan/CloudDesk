import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import LandingPage from "@/app/(marketing)/page";
import MarketingLayout from "@/app/(marketing)/layout";
import * as content from "@/components/marketing/content";
import sitemap from "@/app/sitemap";

function renderLanding() {
  return render(
    <MarketingLayout>
      <LandingPage />
    </MarketingLayout>,
  );
}

describe("landing page content", () => {
  it("gives every factual claim a source", () => {
    const lists = [
      content.TRUST_STRIP,
      content.DIFFERENTIATORS,
      content.AGENTS,
      content.FEATURES,
      content.SAFETY,
      content.SCENARIOS,
      content.DELIVERY,
      content.FAQ,
    ];
    for (const list of lists) for (const item of list) expect((item as { source: string }).source?.length).toBeGreaterThan(0);
    expect(content.QUALITY.source).toBeTruthy();
    expect(content.STATUS.source).toBeTruthy();
  });

  it("lists the eight team members", () => {
    expect(content.TEAM).toHaveLength(8);
    expect(content.TEAM).toContain("Anu L Sasidharan");
  });

  it("covers exactly the 13 demo tickets or fewer without duplicates", () => {
    const ids = content.SCENARIOS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((i) => /^CD-10(0[1-9]|1[0-3])$/.test(i))).toBe(true);
  });
});

describe("landing page render", () => {
  it("has one h1, a main landmark and a skip link", () => {
    const { container } = renderLanding();
    expect(container.querySelectorAll("h1")).toHaveLength(1);
    expect(container.querySelector("main#main")).not.toBeNull();
    expect(screen.getByText("Skip to content")).toHaveAttribute("href", "#main");
  });

  it("states the problem and the human-approval promise in the hero", () => {
    renderLanding();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/approved by a human/);
  });

  it("renders every nav anchor target", () => {
    const { container } = renderLanding();
    for (const l of content.NAV_LINKS) expect(container.querySelector(l.href)).not.toBeNull();
  });

  it("every in-page and internal link resolves", () => {
    const { container } = renderLanding();
    const known = ["/login", "/privacy", "/terms", "/"];
    for (const a of Array.from(container.querySelectorAll("a[href]"))) {
      const href = a.getAttribute("href")!;
      if (href.startsWith("#")) expect(container.querySelector(href), href).not.toBeNull();
      else if (!/^https?:\/\//.test(href)) expect(known, href).toContain(href);
    }
  });

  it("opens external links safely", () => {
    const { container } = renderLanding();
    for (const a of Array.from(container.querySelectorAll('a[href^="http"]'))) {
      expect(a.getAttribute("rel")).toContain("noopener");
    }
  });

  it("makes no claim the project cannot support", () => {
    const { container } = renderLanding();
    const text = container.textContent ?? "";
    const html = container.innerHTML;
    const banned = [/SOC ?2/i, /ISO ?27001/i, /HIPAA/i, /certified/i, /trusted by/i, /our customers/i, /lorem/i, /live in production/i];
    for (const b of banned) expect(text, String(b)).not.toMatch(b);
    expect(html).not.toMatch(/bg-gradient|from-\w|to-\w|linear-gradient/);
  });

  it("labels every scenario as a demo and shows the status honestly", () => {
    renderLanding();
    expect(screen.getAllByText("Demo scenario")).toHaveLength(content.SCENARIOS.length);
    expect(screen.getByText("Not done")).toBeInTheDocument();
  });

  it("includes the footer legal links and team", () => {
    renderLanding();
    expect(screen.getAllByText("Privacy").length).toBeGreaterThan(0);
    expect(screen.getByText("Ruthvik Kumar")).toBeInTheDocument();
  });
});

describe("sitemap", () => {
  it("lists the landing page and legal pages", () => {
    expect(sitemap().map((s) => s.url.replace(/^https?:\/\/[^/]+/, ""))).toEqual(["", "/privacy", "/terms"]);
  });
});
