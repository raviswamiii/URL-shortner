import type { Metadata } from "next";
import { AnalyticsShowcase } from "@/components/home/AnalyticsShowcase";
import { CustomDomain } from "@/components/home/CustomDomain";
import { Faq } from "@/components/home/Faq";
import { Features } from "@/components/home/Features";
import { Hero } from "@/components/home/Hero";
import { CallToAction } from "@/components/shared/CallToAction";

// Title, description and social tags come from the root layout; only the canonical URL is page-specific.
export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

export default function HomePage() {
  return (
    <>
      <Hero />
      <Features />
      <AnalyticsShowcase />
      <CustomDomain />
      <Faq />
      <CallToAction />
    </>
  );
}
