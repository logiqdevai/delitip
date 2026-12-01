"use client";

import { type FC, type RefObject, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowLeft, Download, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  ConfirmationDialog,
  useConfirmationDialog,
} from "@/components/ui/confirmation-dialog";
import { toast } from "@/components/ui/toast";
import { TemplateLanguageSelect } from "@/app/dashboard/access/components/qr-templates/template-editor/template-language-select";
import { useTemplateEditor } from "@/app/dashboard/access/components/qr-templates/template-editor/template-editor-provider";
import { downloadTemplatePdf } from "@/features/qr-templates/utils/qr-template-export.utils";
import { getErrorMessage } from "@/lib/api-error";

interface TemplateEditorToolbarProps {
  canvasRef: RefObject<HTMLDivElement | null>;
  onRequestClose: () => void;
}

export const TemplateEditorToolbar: FC<TemplateEditorToolbarProps> = ({
  canvasRef,
  onRequestClose,
}) => {
  const {
    templateId,
    backToGallery,
    isDirty,
    isSaving,
    isResetting,
    save,
    resetToDefault,
    qrLabel,
  } = useTemplateEditor();
  const t = useTranslations("dashboard.access.templateEditor");
  const [downloading, setDownloading] = useState(false);
  const switchConfirm = useConfirmationDialog();
  const resetConfirm = useConfirmationDialog();

  const requestBackToGallery = () => {
    if (isDirty) {
      switchConfirm.openDialog();
      return;
    }
    backToGallery();
  };

  const handleDownload = async () => {
    if (!canvasRef.current) return;
    setDownloading(true);
    try {
      await downloadTemplatePdf(
        canvasRef.current,
        `${qrLabel || "qr"}-${templateId}`,
      );
    } catch (err) {
      toast.add({
        title: t("downloadFailed"),
        description: getErrorMessage(err, t("tryAgain")),
        type: "error",
      });
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-zinc-100 px-5 py-3">
      <div className="flex items-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="rounded-full"
          onClick={requestBackToGallery}
        >
          <ArrowLeft data-icon="inline-start" className="size-3.5" />
          {t("gallery.backToGallery")}
        </Button>
        <span className="text-sm font-semibold text-ink-charcoal">
          {t(`templateNames.${templateId}`)}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <TemplateLanguageSelect />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={isResetting}
          onClick={resetConfirm.openDialog}
        >
          <RotateCcw data-icon="inline-start" className="size-3.5" />
          {t("reset")}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={downloading}
          onClick={() => void handleDownload()}
        >
          <Download data-icon="inline-start" className="size-3.5" />
          {downloading ? t("preparing") : t("downloadPdf")}
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={!isDirty || isSaving}
          onClick={() => void save()}
        >
          {isSaving ? t("saving") : t("save")}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onRequestClose}
          aria-label={t("closeAria")}
        >
          <X className="size-4" />
        </Button>
      </div>

      <ConfirmationDialog
        state={switchConfirm}
        title={t("switchTitle")}
        description={t("switchDescription")}
        confirmLabel={t("discardConfirm")}
        variant="destructive"
        onConfirm={backToGallery}
      />
      <ConfirmationDialog
        state={resetConfirm}
        title={t("resetTitle")}
        description={t("resetDescription")}
        confirmLabel={t("resetConfirm")}
        variant="destructive"
        isPending={isResetting}
        onConfirm={() => resetToDefault()}
      />
    </div>
  );
};
