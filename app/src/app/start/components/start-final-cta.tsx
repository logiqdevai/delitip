import { type FC } from "react";
import { getTranslations } from "next-intl/server";
import { StartSignUpButton } from "./start-sign-up-button";

export const StartFinalCta: FC = async () => {
  const t = await getTranslations("start.finalCta");

  return (
    <section className="px-4 pb-16 sm:px-6 lg:pb-24">
      <div className="mx-auto max-w-4xl rounded-[2rem] bg-ink-charcoal px-6 py-14 text-center text-ink-foreground">
        <h2 className="text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">
          {t("title")}
        </h2>
        <div className="mt-8 flex flex-col items-center gap-3">
          <StartSignUpButton location="final" className="w-full sm:w-auto">
            {t("cta")}
          </StartSignUpButton>
          <p className="text-sm text-ink-foreground/60">{t("note")}</p>
        </div>
      </div>
    </section>
  );
};
