import { Agents, HowItWorks } from "@/components/marketing/AgentSections";
import { Faq, FinalCta, GetAccess } from "@/components/marketing/ClosingSections";
import { Hero } from "@/components/marketing/Hero";
import { Approaches, Problem, Solution } from "@/components/marketing/ProblemSections";
import { Delivery, Developers, ProjectStatus, Safety, Scenarios } from "@/components/marketing/TrustSections";

/** Section order matches docs/plans/landing-page.md section 2.2. */
export function LandingSections() {
  return (
    <>
      <Hero />
      <Problem />
      <Approaches />
      <Solution />
      <Agents />
      <HowItWorks />
      <Safety />
      <Scenarios />
      <Developers />
      <Delivery />
      <ProjectStatus />
      <GetAccess />
      <Faq />
      <FinalCta />
    </>
  );
}
