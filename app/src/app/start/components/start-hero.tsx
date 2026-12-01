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
          <h1 className="text-4xl leading-[1.1] font-extrabold tracking-tight text-balance sm:text-5xl lg:text-6xl">
            {t("title")}
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-pretty text-zinc-600 sm:text-lg lg:mx-0">
            {t("subtitle")}
          </p>
          <div className="mt-8 flex flex-col items-center gap-3 lg:items-start">
            <StartSignUpButton location="hero" className="w-full sm:w-auto">
              {t("cta")}
            </StartSignUpButton>
            <p className="text-sm text-zinc-600">{t("note")}</p>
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
            className="h-auto w-full rounded-[2rem] border border-ink-charcoal/10 shadow-2xl shadow-ink-charcoal/15"
          />
        </div>
      </div>
    </section>
  );
};
