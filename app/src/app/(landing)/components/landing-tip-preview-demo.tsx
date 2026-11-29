"use client";

import { type FC, useMemo, useState } from "react";
import { NextIntlClientProvider, useLocale, useTranslations } from "next-intl";
import {
  TipFlow,
  type FlowStep,
} from "@/app/[storeSlug]/q/[code]/components/tip-flow";
import type { TipLocale } from "@/app/[storeSlug]/q/[code]/lib/locale-store";
import { MESSAGES_BY_LOCALE } from "@/app/[storeSlug]/q/[code]/messages";
import type { PublicQrCode } from "@/features/qr-codes/interfaces/qr-codes.interfaces";
import type { PublicReviewConfig } from "@/features/reviews/interfaces/reviews.interfaces";
import {
  Currencies,
  Languages,
  StoreIndustries,
  type PublicStore,
} from "@/features/stores/interfaces/stores.interfaces";
import { cn } from "@/lib/utils";

const STEPS: FlowStep[] = ["amount", "select", "review", "done"];

const DEMO_AMOUNTS = [200, 500, 1000];

const DEMO_STORE: PublicStore = {
  id: "demo-store",
  name: "Café Meraki",
  slug: "demo",
  industry: StoreIndustries.CAFE,
  currency: Currencies.EUR,
  suggested_tip_amounts: DEMO_AMOUNTS,
  allow_custom_tip_amount: true,
  primary_language: Languages.EN,
  supported_languages: [Languages.EN],
  public_review_rating_threshold: null,
};

const DEMO_QR: PublicQrCode = {
  qr_code: { id: "demo-qr", label: "Table 4", selection_mode: "CHOOSE_ONE" },
  store: {
    id: DEMO_STORE.id,
    name: DEMO_STORE.name,
    slug: DEMO_STORE.slug,
    currency: DEMO_STORE.currency,
    suggested_tip_amounts: DEMO_AMOUNTS,
    allow_custom_tip_amount: true,
  },
  spots: [],
  employees: [
    { id: "demo-e1", full_name: "Elena K.", position: "Barista" },
    { id: "demo-e2", full_name: "Nikos P.", position: "Waiter" },
  ],
} as PublicQrCode;

const isTipLocale = (value: string): value is TipLocale =>
  value in MESSAGES_BY_LOCALE;

export const LandingTipPreviewDemo: FC = () => {
  const t = useTranslations("landing.tipPreview");
  const appLocale = useLocale();
  const locale: TipLocale = isTipLocale(appLocale) ? appLocale : "en";
  const [step, setStep] = useState<FlowStep>("amount");

  const reviewConfig = useMemo<PublicReviewConfig>(
    () => ({
      review_categories: (["service", "atmosphere", "value"] as const).map(
        (key, index) => ({
          id: `demo-cat-${key}`,
          name: t(`categories.${key}`),
          sort_order: index,
        }),
      ),
      feedback_questions: [],
      public_review_rating_threshold: null,
    }),
    [t],
  );

  return (
    <div className="flex flex-col items-center gap-5">
      <div
        role="tablist"
        aria-label={t("stepsAria")}
        className="flex max-w-full overflow-x-auto rounded-full bg-zinc-100 p-1 [scrollbar-width:none]"
      >
        {STEPS.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={step === id}
            onClick={() => setStep(id)}
            className={cn(
              "shrink-0 rounded-full px-4 py-2 text-xs font-semibold whitespace-nowrap transition",
              step === id
                ? "bg-white text-ink-charcoal shadow-xs"
                : "text-zinc-500 hover:text-ink-charcoal",
            )}
          >
            {t(`steps.${id}`)}
          </button>
        ))}
      </div>

      <div className="h-[640px] w-full max-w-[360px] overflow-hidden rounded-[2.5rem] border-[8px] border-ink-charcoal bg-paper-offwhite shadow-2xl">
        <div className="h-full overflow-y-auto overscroll-contain">
          <NextIntlClientProvider
            locale={locale}
            messages={MESSAGES_BY_LOCALE[locale]}
          >
            <TipFlow
              key={`${step}|${locale}`}
              storeSlug={DEMO_STORE.slug}
              code="demo"
              store={DEMO_STORE}
              qr={DEMO_QR}
              preview={{ step, amount: DEMO_AMOUNTS[1], reviewConfig }}
            />
          </NextIntlClientProvider>
        </div>
      </div>
    </div>
  );
};
