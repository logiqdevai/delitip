"use client";

import { type FC, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowRight, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  TEMPLATE_CANVAS_HEIGHT,
  TEMPLATE_CANVAS_WIDTH,
  TemplateCanvas,
} from "@/app/dashboard/access/components/qr-templates/template-canvas";
import { TemplateLanguageSelect } from "@/app/dashboard/access/components/qr-templates/template-editor/template-language-select";
import { useTemplateEditor } from "@/app/dashboard/access/components/qr-templates/template-editor/template-editor-provider";
import {
  buildDefaultCanvas,
  buildDefaultElements,
  getTemplateStructuralShape,
} from "@/features/qr-templates/config/qr-template-layouts.config";
import { QR_TEMPLATES } from "@/features/qr-templates/config/qr-templates.config";
import type { QrTemplateMeta } from "@/features/qr-templates/interfaces/qr-templates.interfaces";
import { cn } from "@/lib/utils";

const PREVIEW_HEIGHT = 236;
const PREVIEW_SCALE = PREVIEW_HEIGHT / TEMPLATE_CANVAS_HEIGHT;

/** The store's own card, exactly as it would print, scaled into the tile. */
function LivePreview({ template }: { template: QrTemplateMeta }) {
  const { store, qrLabel, qrObjectUrl, logoObjectUrl, contentLocale } =
    useTemplateEditor();
  const elements = useMemo(
    () => buildDefaultElements(template.id, store, contentLocale),
    [template.id, store, contentLocale],
  );
  if (!qrObjectUrl) return null;

  return (
    <div
      style={{
        width: TEMPLATE_CANVAS_WIDTH * PREVIEW_SCALE,
        height: PREVIEW_HEIGHT,
      }}
      className="relative"
    >
      <div
        style={{
          transform: `scale(${PREVIEW_SCALE})`,
          transformOrigin: "top left",
        }}
        className="absolute top-0 left-0 drop-shadow-[0_18px_30px_rgba(0,0,0,0.45)]"
      >
        <TemplateCanvas
          elements={elements}
          canvas={buildDefaultCanvas(template.id)}
          structural={getTemplateStructuralShape(template.id)}
          store={store}
          qrLabel={qrLabel}
          qrObjectUrl={qrObjectUrl}
          logoObjectUrl={logoObjectUrl}
        />
      </div>
    </div>
  );
}

function GalleryTile({
  template,
  index,
}: {
  template: QrTemplateMeta;
  index: number;
}) {
  const t = useTranslations("dashboard.access.templateEditor");
  const { openTemplate } = useTemplateEditor();
  const [hovered, setHovered] = useState(false);

  return (
    <button
      type="button"
      aria-label={t(`templateNames.${template.id}`)}
      onClick={() => openTemplate(template.id)}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      style={{ animationDelay: `${index * 35}ms` }}
      className="group animate-in fade-in-0 slide-in-from-bottom-2 [animation-fill-mode:both] flex flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white text-left shadow-xs transition-all duration-300 hover:-translate-y-1 hover:border-zinc-300 hover:shadow-xl focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none"
    >
      <div className="relative aspect-[349/367] w-full overflow-hidden bg-zinc-900">
        <img
          src={template.thumbnailSrc}
          alt={t(`templateNames.${template.id}`)}
          loading="lazy"
          className={cn(
            "absolute inset-0 size-full object-cover transition-all duration-500",
            hovered && "scale-110 blur-md brightness-[0.45]",
          )}
        />
        <div
          className={cn(
            "absolute inset-0 flex items-center justify-center transition-all duration-500",
            hovered
              ? "scale-100 opacity-100"
              : "pointer-events-none scale-95 opacity-0",
          )}
        >
          {hovered ? <LivePreview template={template} /> : null}
        </div>
        <span
          className={cn(
            "absolute top-2.5 left-2.5 flex items-center gap-1 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-zinc-700 shadow-sm backdrop-blur transition-opacity duration-300",
            hovered ? "opacity-100" : "opacity-0",
          )}
        >
          <Sparkles className="size-3 text-brand-600" />
          {t("gallery.hoverHint")}
        </span>
      </div>
      <div className="flex items-center justify-between gap-2 px-3.5 py-3">
        <span className="truncate text-sm font-semibold text-ink-charcoal">
          {t(`templateNames.${template.id}`)}
        </span>
        <span className="hidden shrink-0 items-center gap-1 text-xs font-semibold text-ink-charcoal group-hover:flex group-focus-visible:flex">
          {t("gallery.choose")}
          <ArrowRight className="size-3.5" />
        </span>
      </div>
    </button>
  );
}

export const TemplateGallery: FC<{ onRequestClose: () => void }> = ({
  onRequestClose,
}) => {
  const t = useTranslations("dashboard.access.templateEditor");

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-start justify-between gap-4 border-b border-zinc-100 px-6 py-5">
        <div>
          <h2 className="text-lg font-bold text-ink-charcoal">
            {t("gallery.title")}
          </h2>
          <p className="mt-0.5 text-sm text-zinc-500">{t("gallery.subtitle")}</p>
        </div>
        <div className="flex items-center gap-3">
          <TemplateLanguageSelect />
          <span className="hidden rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-semibold text-zinc-600 sm:inline">
            {t("gallery.printReady")}
          </span>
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
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto bg-zinc-50 p-6">
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {QR_TEMPLATES.map((template, index) => (
            <GalleryTile key={template.id} template={template} index={index} />
          ))}
        </div>
      </div>
    </div>
  );
};
