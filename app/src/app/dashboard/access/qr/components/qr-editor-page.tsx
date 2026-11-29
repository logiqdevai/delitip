"use client";

import { type FC, Suspense } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowLeft, ExternalLink, QrCode } from "lucide-react";
import { DashboardPageHeader } from "@/app/dashboard/components/dashboard-shared";
import { QrEditorProvider } from "@/app/dashboard/access/qr/components/qr-editor-provider";
import { QrEditorSidebar } from "@/app/dashboard/access/qr/components/qr-editor-sidebar";
import { QrTipPreview } from "@/app/dashboard/access/qr/components/qr-tip-preview";
import { AppearanceSection } from "@/app/dashboard/access/qr/components/sections/appearance-section";
import { DetailsSection } from "@/app/dashboard/access/qr/components/sections/details-section";
import { PrintSection } from "@/app/dashboard/access/qr/components/sections/print-section";
import { RecipientsSection } from "@/app/dashboard/access/qr/components/sections/recipients-section";
import { ReviewsSection } from "@/app/dashboard/access/qr/components/sections/reviews-section";
import { TippingSection } from "@/app/dashboard/access/qr/components/sections/tipping-section";
import { useQrEditor } from "@/app/dashboard/access/qr/hooks/use-qr-editor";
import { ActionButtonWithPending } from "@/components/ui/action-button-with-pending";
import { Button, buttonVariants } from "@/components/ui/button";
import { DetailSkeleton } from "@/components/ui/detail-skeleton";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getQrEditorSectionOption,
  QrEditorSections,
  type QrEditorSection,
} from "@/config/constants/dropdowns/qr-codes/qr-editor-section.options";
import { useQrCode } from "@/features/qr-codes/hooks/use-qr-codes";
import { useStore } from "@/features/stores/hooks/use-stores";
import { useWorkspace } from "@/features/stores/hooks/use-workspace";
import { cn } from "@/lib/utils";
import {
  QR_EDITOR_EMPLOYEE_PARAM,
  QR_EDITOR_SECTION_PARAM,
  Routes,
} from "@/routes/routes";

interface QrEditorPageProps {
  /** Omit to create a new QR code. */
  qrId?: string;
}

const SECTION_COMPONENTS: Record<QrEditorSection, FC> = {
  [QrEditorSections.DETAILS]: DetailsSection,
  [QrEditorSections.RECIPIENTS]: RecipientsSection,
  [QrEditorSections.APPEARANCE]: AppearanceSection,
  [QrEditorSections.TIPPING]: TippingSection,
  [QrEditorSections.REVIEWS]: ReviewsSection,
  [QrEditorSections.PRINT]: PrintSection,
};

const EditorSkeleton: FC = () => (
  <div className="space-y-6">
    <DetailSkeleton fieldCount={2} />
    <div className="flex flex-col gap-6 lg:flex-row">
      <Skeleton className="h-64 w-full rounded-2xl lg:w-48" />
      <Skeleton className="h-96 w-full rounded-2xl" />
      <Skeleton className="h-[640px] w-full rounded-[2rem] lg:w-[360px]" />
    </div>
  </div>
);

const QrEditorLayout: FC = () => {
  const t = useTranslations("dashboard.access.qrEditor.page");
  const { form, store, isEdit, isDirty, isSaving, save, discard, qr } =
    useQrEditor();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const sectionParam = searchParams.get(QR_EDITOR_SECTION_PARAM);
  const active = getQrEditorSectionOption(sectionParam).id;
  const ActiveSection = SECTION_COMPONENTS[active];

  const handleSelect = (section: QrEditorSection) => {
    const params = new URLSearchParams(searchParams);
    if (section === QrEditorSections.DETAILS) {
      params.delete(QR_EDITOR_SECTION_PARAM);
    } else {
      params.set(QR_EDITOR_SECTION_PARAM, section);
    }
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    });
  };

  const hasErrors = Object.keys(form.formState.errors).length > 0;

  return (
    <div className="space-y-6">
      <div className="sticky -top-4 z-20 -mx-4 bg-zinc-50 px-4 pt-4 pb-3 sm:-top-6 sm:-mx-6 sm:px-6 sm:pt-6 lg:-top-8 lg:-mx-8 lg:px-8 lg:pt-8">
        <DashboardPageHeader
          leading={
            <Link
              href={Routes.dashboard.access}
              aria-label={t("allQrCodes")}
              title={t("allQrCodes")}
              className="flex size-9 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-500 transition hover:text-ink-charcoal focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <ArrowLeft className="size-4" strokeWidth={2} />
            </Link>
          }
          title={
            qr ? (
              <span className="inline-flex items-center gap-2">
                {qr.label}
                <Link
                  href={Routes.tip(store.slug, qr.code)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t("openTipPageAria")}
                  title={t("openTipPageTitle")}
                  className="flex size-7 items-center justify-center rounded-full text-zinc-400 transition hover:bg-brand-50 hover:text-brand-700 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <ExternalLink className="size-4" strokeWidth={2} />
                </Link>
              </span>
            ) : (
              t("newQrCode")
            )
          }
          description={t("description")}
          actions={
            <>
              {isDirty ? (
                <span className="text-base font-medium text-zinc-400">
                  {t("unsaved")}
                </span>
              ) : null}
              <Button
                type="button"
                variant="outline"
                disabled={!isDirty || isSaving}
                onClick={discard}
              >
                {t("discard")}
              </Button>
              <ActionButtonWithPending
                type="button"
                isPending={isSaving}
                disabled={(isEdit && !isDirty) || hasErrors}
                onClick={() => void save()}
              >
                {isEdit ? t("saveChanges") : t("create")}
              </ActionButtonWithPending>
            </>
          }
        />
      </div>

      <div className="flex flex-col gap-6 2xl:flex-row 2xl:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-6 lg:flex-row lg:items-start">
          <QrEditorSidebar active={active} onSelect={handleSelect} />

          <div className="min-w-0 flex-1">
            <ActiveSection />
          </div>
        </div>

        <aside
          aria-label={t("previewAria")}
          className={cn(
            "mx-auto w-full max-w-[500px] shrink-0 2xl:sticky 2xl:top-6 2xl:mx-0 2xl:w-[500px]",
          )}
        >
          <QrTipPreview />
        </aside>
      </div>
    </div>
  );
};

const QrEditorLoader: FC<QrEditorPageProps> = ({ qrId }) => {
  const t = useTranslations("dashboard.access.qrEditor.page");
  const { store: workspaceStore, isPending, isReady } = useWorkspace();
  const storeQuery = useStore(workspaceStore?.id ?? "");
  const qrQuery = useQrCode(qrId ?? "");
  const store = storeQuery.data ?? workspaceStore;
  const employeeParam = useSearchParams().get(QR_EDITOR_EMPLOYEE_PARAM);

  if (isPending || (qrId && qrQuery.isPending)) {
    return <EditorSkeleton />;
  }

  if (!isReady || !store) {
    return (
      <Empty className="border border-dashed border-zinc-200 bg-white py-16">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <QrCode />
          </EmptyMedia>
          <EmptyTitle>{t("noStoreTitle")}</EmptyTitle>
          <EmptyDescription>
            {t("noStoreDescription")}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  if (qrId && (qrQuery.isError || !qrQuery.data)) {
    return (
      <Empty className="border border-dashed border-zinc-200 bg-white py-16">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <QrCode />
          </EmptyMedia>
          <EmptyTitle>{t("notFoundTitle")}</EmptyTitle>
          <EmptyDescription>
            {t("notFoundDescription")}
          </EmptyDescription>
        </EmptyHeader>
        <Link
          href={Routes.dashboard.access}
          className={buttonVariants({ variant: "outline" })}
        >
          {t("backToQrCodes")}
        </Link>
      </Empty>
    );
  }

  return (
    <QrEditorProvider
      // Remount with fresh form defaults when switching QR codes or stores.
      key={`${store.id}:${qrId ?? "new"}`}
      store={store}
      qr={qrId ? (qrQuery.data ?? null) : null}
      defaultEmployeeIds={!qrId && employeeParam ? [employeeParam] : undefined}
    >
      <QrEditorLayout />
    </QrEditorProvider>
  );
};

export const QrEditorPage: FC<QrEditorPageProps> = (props) => {
  return (
    <Suspense fallback={<EditorSkeleton />}>
      <QrEditorLoader {...props} />
    </Suspense>
  );
};
