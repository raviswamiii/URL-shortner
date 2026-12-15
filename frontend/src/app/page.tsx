import { AnalyticsShowcase } from "@/components/home/AnalyticsShowcase";
import { CallToAction } from "@/components/shared/CallToAction";
import { CustomDomain } from "@/components/home/CustomDomain";
import { Faq } from "@/components/home/Faq";
import { Features } from "@/components/home/Features";
import { Hero } from "@/components/home/Hero";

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
