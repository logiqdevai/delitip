import { type FC, Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { LandingTipPreviewDemo } from "./landing-tip-preview-demo";

const POINT_KEYS = ["noApp", "yourBrand", "yourLanguage"] as const;

export const LandingTipPreview: FC = async () => {
  const t = await getTranslations("landing.tipPreview");

  return (
    <section
      id="customer-view"
      className="mx-auto max-w-7xl px-6 py-20 lg:py-28"
    >
      <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-2 lg:gap-16">
        <div className="min-w-0">
          <p className="text-xs tracking-[0.2em] text-zinc-500 uppercase">
            {t("eyebrow")}
          </p>
          <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-ink-charcoal sm:text-4xl lg:text-5xl">
            {t("title")}
          </h2>
          <p className="mt-4 max-w-xl text-sm text-zinc-500 lg:text-[18px]">
            {t("subtitle")}
          </p>
          <ul className="mt-8 space-y-3 text-sm text-zinc-600 lg:text-base">
            {POINT_KEYS.map((key) => (
              <li key={key} className="flex gap-3">
                <span aria-hidden className="font-semibold text-brand-800">
                  ✦
                </span>
                <span>{t(`points.${key}`)}</span>
              </li>
            ))}
          </ul>
        </div>

        <Suspense fallback={<div className="h-[700px]" />}>
          <LandingTipPreviewDemo />
        </Suspense>
      </div>
    </section>
  );
};
