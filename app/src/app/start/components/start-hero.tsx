import { type FC } from "react";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { StartSignUpButton } from "./start-sign-up-button";

export const StartHero: FC = async () => {
  const t = await getTranslations("start.hero");

  return (
    <section className="px-4 pt-8 pb-14 sm:px-6 lg:pt-16 lg:pb-24">
      <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16">
        <div className="text-center lg:text-left">
          <h1 className="text-5xl leading-[1.08] font-extrabold tracking-tight text-balance sm:text-6xl lg:text-7xl">
            {t.rich("title", {
              hl: (chunks) => (
                <span className="inline-block rounded-2xl bg-electric-lime px-3 pb-1">
                  {chunks}
                </span>
              ),
            })}
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-lg leading-relaxed text-pretty text-forest-muted sm:text-xl lg:mx-0">
            {t("subtitle")}
          </p>
          <div className="mt-8 flex flex-col items-center gap-3 lg:items-start">
            <StartSignUpButton location="hero" className="w-full sm:w-auto">
              {t("cta")}
            </StartSignUpButton>
            <p className="text-sm text-forest-muted">{t("note")}</p>
          </div>
        </div>

        <div className="mx-auto w-full max-w-[19rem] lg:max-w-sm">
          <Image
            src="/start/tip-page.webp"
            alt={t("imageAlt")}
            width={685}
            height={1279}
            priority
            sizes="(min-width: 1024px) 24rem, 19rem"
            className="h-auto w-full rounded-[2rem] border border-forest-line shadow-2xl shadow-forest-ink/20"
          />
        </div>
      </div>
    </section>
  );
};
