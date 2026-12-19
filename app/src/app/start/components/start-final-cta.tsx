import { type FC } from "react";
import { getTranslations } from "next-intl/server";
import { StartSignUpButton } from "./start-sign-up-button";

export const StartFinalCta: FC = async () => {
  const t = await getTranslations("start.finalCta");

  return (
    <section className="bg-forest px-4 py-16 text-cream sm:px-6 lg:py-24">
      <div className="mx-auto max-w-6xl">
        <h2 className="max-w-3xl text-4xl leading-[1.05] font-extrabold tracking-tight text-balance sm:text-5xl lg:text-6xl">
          {t("title")}
        </h2>
        <div className="mt-8 flex flex-col items-start gap-3">
          <StartSignUpButton location="final" tone="lime" className="w-full sm:w-auto">
            {t("cta")}
          </StartSignUpButton>
          <p className="text-sm text-cream/80">{t("note")}</p>
        </div>
      </div>
    </section>
  );
};
