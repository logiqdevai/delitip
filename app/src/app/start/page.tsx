import { type FC } from "react";
import { type Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { StartHeader } from "./components/start-header";
import { StartHero } from "./components/start-hero";
import { StartHowItWorks } from "./components/start-how-it-works";
import { StartBenefits } from "./components/start-benefits";
import { StartProductVisuals } from "./components/start-product-visuals";
import { StartFaq } from "./components/start-faq";
import { StartFinalCta } from "./components/start-final-cta";
import { StartFooter } from "./components/start-footer";

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations("start");
  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    // Ad traffic only: keep it out of search results.
    robots: { index: false, follow: false },
  };
};

const StartPage: FC = () => {
  return (
    <div className="bg-paper-offwhite text-ink-charcoal antialiased">
      <StartHeader />
      <main>
        <StartHero />
        <StartHowItWorks />
        <StartBenefits />
        <StartProductVisuals />
        <StartFaq />
        <StartFinalCta />
      </main>
      <StartFooter />
    </div>
  );
};

export default StartPage;
