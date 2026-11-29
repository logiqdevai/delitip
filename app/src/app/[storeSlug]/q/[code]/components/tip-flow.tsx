"use client";

import { trackEvent } from "@/lib/analytics/analytics";
import { AnalyticsEvents } from "@/config/constants/analytics-events";
import {
  type CSSProperties,
  type FC,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import type { PublicQrCode } from "@/features/qr-codes/interfaces/qr-codes.interfaces";
import type { PublicStore } from "@/features/stores/interfaces/stores.interfaces";
import { usePublicReviewConfig } from "@/features/reviews/hooks/use-reviews";
import type { PublicReviewConfig } from "@/features/reviews/interfaces/reviews.interfaces";
import { getReadableTextColor } from "@/lib/color";
import { cn } from "@/lib/utils";
import { Routes } from "@/routes/routes";
import { StoreHero } from "@/app/[storeSlug]/q/[code]/components/store-hero";
import { LanguageSelector } from "@/app/[storeSlug]/q/[code]/components/language-selector";
import { AmountStep } from "@/app/[storeSlug]/q/[code]/components/steps/amount-step";
import { RecipientStep } from "@/app/[storeSlug]/q/[code]/components/steps/recipient-step";
import {
  ReviewStep,
  type RecipientKind,
  emptyReviewDraft,
  type ReviewDraft,
} from "@/app/[storeSlug]/q/[code]/components/steps/review-step";
import { DoneStep } from "@/app/[storeSlug]/q/[code]/components/steps/done-step";
import { CheckoutStatusStep } from "@/app/[storeSlug]/q/[code]/components/steps/checkout-status-step";

/**
 * Renders the flow inside the dashboard editor: no fetching, routing, global
 * locale store or real checkout. The parent remounts the flow (via `key`)
 * when it wants to jump to another step.
 */
export interface TipFlowPreview {
  step: FlowStep;
  amount: number;
  reviewConfig?: PublicReviewConfig;
}

interface TipFlowProps {
  storeSlug: string;
  code: string;
  store: PublicStore;
  qr: PublicQrCode;
  preview?: TipFlowPreview;
}

export type FlowStep = "amount" | "select" | "review" | "done";

// Past this many recipients, naming everyone gets unwieldy; say "the team".
const MAX_NAMED_RECIPIENTS = 3;

const PREVIEW_TIP_ID = "preview-tip";

const TIP_QUERY_PARAM = "tip";
const DEFAULT_PRIMARY_COLOR = "#C8F169";
const DEFAULT_SECONDARY_COLOR = "#9FBF3E";

const stepEase = [0.22, 1, 0.36, 1] as const;
const stepVariants = {
  enter: { opacity: 0, y: 16 },
  center: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -16 },
};

export const TipFlow: FC<TipFlowProps> = ({
  storeSlug,
  code,
  store,
  qr,
  preview,
}) => {
  const t = useTranslations("tipFlow");
  // An empty slug disables the query, so previews never hit the network.
  const { data: fetchedReviewConfig } = usePublicReviewConfig(
    preview ? "" : storeSlug,
  );
  const reviewConfig = preview ? preview.reviewConfig : fetchedReviewConfig;
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const recoveredTipId = preview ? null : searchParams.get(TIP_QUERY_PARAM);

  const employees = qr.employees;
  const mode = qr.qr_code.selection_mode;
  const interactive =
    employees.length > 1 &&
    (mode === "CHOOSE_ONE" || mode === "CHOOSE_MANY");

  const initialSelectedIds = useMemo(() => {
    if (employees.length === 0) return [];
    if (employees.length === 1) return [employees[0].id];
    if (mode === "TEAM") return employees.map((employee) => employee.id);
    return [];
  }, [employees, mode]);

  const needsRecipientStep = employees.length > 0;

  // Sent with every funnel event so each step can be broken down by store / QR.
  const funnelProps = {
    store_slug: storeSlug,
    store_id: store.id,
    qr_code_id: qr.qr_code.id,
  };

  useEffect(() => {
    if (preview) return;
    // Coming back from the payment provider is not a new scan.
    trackEvent(
      recoveredTipId
        ? AnalyticsEvents.tipCheckoutReturned
        : AnalyticsEvents.tipPageViewed,
      funnelProps,
    );
    // Once per page load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [step, setStep] = useState<FlowStep>(
    preview?.step ?? (recoveredTipId ? "done" : "amount"),
  );

  useEffect(() => {
    if (preview || step !== "review") return;
    trackEvent(AnalyticsEvents.tipReviewViewed, {
      ...funnelProps,
      value: amount / 100,
      currency: store.currency,
    });
    // Fires each time the customer reaches the review step.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);
  const mainRef = useRef<HTMLElement>(null);
  const isFirstStepRender = useRef(true);

  // Each step is a new screen: start it at the top. In the landing preview
  // the flow lives inside a scrollable phone frame instead of the window.
  useEffect(() => {
    if (isFirstStepRender.current) {
      isFirstStepRender.current = false;
      return;
    }
    if (preview) {
      mainRef.current?.parentElement?.scrollTo({ top: 0 });
    } else {
      window.scrollTo({ top: 0 });
    }
    // Only when the step changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const [selectedEmployeeIds, setSelectedEmployeeIds] =
    useState<string[]>(initialSelectedIds);
  const [amount, setAmount] = useState(preview?.amount ?? 0);
  const [reviewDraft, setReviewDraft] = useState<ReviewDraft>(emptyReviewDraft);

  const toggleEmployee = (id: string) => {
    setSelectedEmployeeIds((current) => {
      if (mode === "CHOOSE_MANY") {
        return current.includes(id)
          ? current.filter((existing) => existing !== id)
          : [...current, id];
      }
      return [id];
    });
  };

  const recipientLabel =
    employees.length === 0
      ? store.name
      : selectedEmployeeIds.length === 0 ||
          selectedEmployeeIds.length > MAX_NAMED_RECIPIENTS
        ? t("teamFallback")
        : employees
            .filter((employee) => selectedEmployeeIds.includes(employee.id))
            .map((employee) => employee.full_name)
            .join(" & ");

  const recipientKind: RecipientKind =
    employees.length === 0
      ? "store"
      : employees.length > 1 && mode === "TEAM"
        ? "team"
        : "people";

  const primary =
    store.primary_color?.trim() ||
    qr.store.primary_color?.trim() ||
    DEFAULT_PRIMARY_COLOR;
  const secondary =
    store.secondary_color?.trim() ||
    qr.store.secondary_color?.trim() ||
    DEFAULT_SECONDARY_COLOR;
  const primaryForeground = getReadableTextColor(primary);
  const themeStyle = {
    "--tip-primary": primary,
    "--tip-secondary": secondary,
    "--tip-primary-foreground": primaryForeground,
  } as CSSProperties;
  const logoUrl = store.logo_url ?? qr.store.logo_url;
  const welcome =
    store.welcome_message?.trim() ||
    t("welcomeFallback", { storeName: store.name });

  const resetFlow = () => {
    setStep("amount");
    setSelectedEmployeeIds(initialSelectedIds);
    setAmount(0);
    setReviewDraft(emptyReviewDraft);
    if (!preview) router.replace(pathname, { scroll: false });
  };

  return (
    <main
      ref={mainRef}
      className={cn(
        "relative mx-auto flex w-full max-w-md flex-col bg-paper-offwhite",
        preview ? "min-h-full" : "min-h-dvh",
      )}
      style={themeStyle}
    >
      {preview ? null : (
        <div className="absolute top-3 right-3 z-10">
          <LanguageSelector
            supportedLanguages={store.supported_languages}
            primaryLanguage={store.primary_language}
          />
        </div>
      )}

      <AnimatePresence mode="wait" initial={false}>
        {step === "amount" ? (
          <motion.div
            key="amount"
            variants={stepVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.28, ease: stepEase }}
            className="flex flex-1 flex-col"
          >
            <StoreHero
              store={store}
              logoUrl={logoUrl}
              welcome={welcome}
              showLogoRing={!preview}
            />
            <AmountStep
              currency={store.currency}
              suggestedAmounts={store.suggested_tip_amounts}
              allowCustomAmount={store.allow_custom_tip_amount}
              showRecipientSubtitle={!interactive}
              chooseMode={interactive ? mode : undefined}
              recipientLabel={recipientLabel}
              onContinue={(value) => {
                if (!preview) {
                  trackEvent(AnalyticsEvents.tipAmountSelected, {
                    ...funnelProps,
                    value: value / 100,
                    currency: store.currency,
                  });
                }
                setAmount(value);
                setStep(needsRecipientStep ? "select" : "review");
              }}
            />
          </motion.div>
        ) : step === "select" ? (
          <motion.div
            key="select"
            variants={stepVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.28, ease: stepEase }}
            className="flex flex-1 flex-col"
          >
            <StoreHero
              store={store}
              logoUrl={logoUrl}
              showLogoRing={!preview}
            />
            <RecipientStep
              storeName={store.name}
              industry={store.industry}
              employees={employees}
              mode={mode}
              interactive={interactive}
              selectedEmployeeIds={selectedEmployeeIds}
              onToggle={toggleEmployee}
              onBack={() => setStep("amount")}
              onContinue={() => {
                if (!preview) {
                  trackEvent(AnalyticsEvents.tipRecipientsSelected, {
                    ...funnelProps,
                    recipient_count: selectedEmployeeIds.length,
                    selection_mode: mode,
                  });
                }
                setStep("review");
              }}
            />
          </motion.div>
        ) : step === "review" ? (
          <motion.div
            key="review"
            variants={stepVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.28, ease: stepEase }}
            className="flex flex-1 flex-col"
          >
            <ReviewStep
              qrCodeId={qr.qr_code.id}
              storeId={store.id}
              storeSlug={storeSlug}
              code={code}
              amount={amount}
              currency={store.currency}
              recipientLabel={recipientLabel}
              recipientKind={recipientKind}
              selectionMode={mode}
              selectedEmployeeIds={selectedEmployeeIds}
              config={reviewConfig}
              draft={reviewDraft}
              onChange={setReviewDraft}
              onBack={() => setStep(needsRecipientStep ? "select" : "amount")}
              onPreviewPay={preview ? () => setStep("done") : undefined}
            />
          </motion.div>
        ) : step === "done" && recoveredTipId ? (
          <motion.div
            key="done"
            variants={stepVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.28, ease: stepEase }}
            className="flex flex-1 flex-col"
          >
            <CheckoutStatusStep
              tipId={recoveredTipId}
              analyticsProps={funnelProps}
              storeName={store.name}
              industry={store.industry}
              onRestart={resetFlow}
            />
          </motion.div>
        ) : step === "done" && preview ? (
          <motion.div
            key="preview-done"
            variants={stepVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.28, ease: stepEase }}
            className="flex flex-1 flex-col"
          >
            <DoneStep
              review={null}
              tipId={PREVIEW_TIP_ID}
              amount={amount}
              currency={store.currency}
              storeName={store.name}
              industry={store.industry}
              recipientLabel={recipientLabel}
              thankYouMessage={store.thank_you_message ?? undefined}
              disableCelebration
              onRestart={resetFlow}
            />
          </motion.div>
        ) : null}
      </AnimatePresence>

      <footer className="border-t border-zinc-100 px-4 py-4 text-center text-[11px] font-medium text-zinc-400">
        {t("footerPrefix")}{" "}
        {preview ? (
          <span className="font-semibold text-zinc-700">delitip</span>
        ) : (
          <Link
            href={Routes.home}
            className="font-semibold text-zinc-700 transition hover:text-ink-charcoal"
          >
            delitip
          </Link>
        )}{" "}
        • {t("footerSuffix")}
      </footer>
    </main>
  );
};
