"use client";

import { type FC, useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import {
  TEMPLATE_CANVAS_HEIGHT,
  TEMPLATE_CANVAS_WIDTH,
  TemplateCanvas,
} from "@/app/dashboard/access/components/qr-templates/template-canvas";
import {
  buildDefaultCanvas,
  buildDefaultElements,
  getTemplateStructuralShape,
} from "@/features/qr-templates/config/qr-template-layouts.config";
import { QR_TEMPLATES } from "@/features/qr-templates/config/qr-templates.config";
import type {
  TemplateElement,
  TemplateTextElement,
} from "@/features/qr-templates/interfaces/qr-template-elements.interfaces";
import { renderQrDataUrl } from "@/features/qr-codes/utils/qr-tip-url.utils";
import {
  Currencies,
  Languages,
  StoreIndustries,
  type Store,
} from "@/features/stores/interfaces/stores.interfaces";
import { cn } from "@/lib/utils";

const TEMPLATE_ID = QR_TEMPLATES[0].id;
const DEMO_QR_URL = "https://delitip.com";
const SWATCHES = [
  "#C8F169",
  "#181A1B",
  "#B5654A",
  "#2F5D46",
  "#F3E9D8",
  "#FFFFFF",
] as const;
const MIN_SIZE = 10;
const MAX_SIZE = 40;
const CHIP_LABEL_LENGTH = 14;
const PREVIEW_SCALE = 0.62;
const LABEL_CLASS = "text-[11px] font-semibold text-zinc-400 uppercase";

const DEMO_STORE: Store = {
  id: "demo-store",
  organization_id: "demo-org",
  name: "Café Meraki",
  slug: "demo",
  industry: StoreIndustries.CAFE,
  is_active: true,
  timezone: "Europe/Athens",
  primary_language: Languages.EN,
  supported_languages: [Languages.EN],
  currency: Currencies.EUR,
  suggested_tip_amounts: [],
  allow_custom_tip_amount: true,
  created_at: "",
  updated_at: "",
};

const isText = (element: TemplateElement): element is TemplateTextElement =>
  element.kind === "text";

export const LandingQrMiniEditor: FC = () => {
  const t = useTranslations("landing.qrDesigns.editor.panel");
  const [elements, setElements] = useState<TemplateElement[] | null>(null);
  const [background, setBackground] = useState<string | null>(null);
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Seeded after mount: the layouts resolve their sample copy through the
  // client-side translator, which isn't ready during server rendering.
  useEffect(() => {
    let cancelled = false;
    renderQrDataUrl(DEMO_QR_URL, 512, { ecc: "H" }).then((url) => {
      if (cancelled) return;
      const seeded = buildDefaultElements(TEMPLATE_ID, DEMO_STORE);
      setElements(seeded);
      setBackground(buildDefaultCanvas(TEMPLATE_ID).backgroundColor);
      setSelectedId(seeded.find(isText)?.id ?? null);
      setQrUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const texts = useMemo(() => (elements ?? []).filter(isText), [elements]);
  const selected = texts.find((element) => element.id === selectedId);

  const patchText = (patch: Partial<TemplateTextElement>) => {
    setElements((current) =>
      (current ?? []).map((element) =>
        element.id === selectedId && isText(element)
          ? { ...element, ...patch }
          : element,
      ),
    );
  };

  const swatchClass = (active: boolean) =>
    cn(
      "size-6 rounded-full border border-zinc-200 transition hover:scale-110",
      active && "ring-2 ring-ink-charcoal ring-offset-2",
    );

  return (
    <div className="grid grid-cols-1 items-center gap-5 rounded-2xl border border-zinc-200 bg-white p-4 shadow-xl sm:grid-cols-[auto_1fr] sm:gap-6 sm:p-5">
      <div className="flex justify-center rounded-xl bg-zinc-100 p-4">
        <div
          style={{
            width: TEMPLATE_CANVAS_WIDTH * PREVIEW_SCALE,
            height: TEMPLATE_CANVAS_HEIGHT * PREVIEW_SCALE,
          }}
        >
          {elements && background && qrUrl ? (
            <div
              style={{
                width: TEMPLATE_CANVAS_WIDTH,
                height: TEMPLATE_CANVAS_HEIGHT,
                transform: `scale(${PREVIEW_SCALE})`,
                transformOrigin: "top left",
              }}
            >
              <TemplateCanvas
                elements={elements}
                canvas={{ backgroundColor: background }}
                structural={getTemplateStructuralShape(TEMPLATE_ID)}
                store={DEMO_STORE}
                qrLabel={DEMO_STORE.name}
                qrObjectUrl={qrUrl}
                className="shadow-xl"
              />
            </div>
          ) : (
            <div className="size-full animate-pulse rounded-lg bg-zinc-200" />
          )}
        </div>
      </div>

      <div className="min-w-0 space-y-4">
        {texts.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {texts.map((element) => (
              <button
                key={element.id}
                type="button"
                aria-pressed={element.id === selectedId}
                onClick={() => setSelectedId(element.id)}
                className={cn(
                  "rounded-full px-3 py-1 text-[11px] font-semibold transition",
                  element.id === selectedId
                    ? "bg-ink-charcoal text-electric-lime"
                    : "bg-zinc-100 text-zinc-500 hover:text-ink-charcoal",
                )}
              >
                {element.content
                  .replace(/\s+/g, " ")
                  .trim()
                  .slice(0, CHIP_LABEL_LENGTH)}
              </button>
            ))}
          </div>
        )}

        {selected && (
          <>
            <div>
              <label htmlFor="landing-qr-text" className={LABEL_CLASS}>
                {t("text")}
              </label>
              <textarea
                id="landing-qr-text"
                rows={2}
                value={selected.content}
                onChange={(event) => patchText({ content: event.target.value })}
                className="mt-1.5 w-full resize-none rounded-lg border border-zinc-200 px-2.5 py-2 text-base text-ink-charcoal outline-none focus:border-ink-charcoal sm:text-sm"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="landing-qr-size" className={LABEL_CLASS}>
                  {t("size")}
                </label>
                <input
                  id="landing-qr-size"
                  type="range"
                  min={MIN_SIZE}
                  max={MAX_SIZE}
                  value={selected.fontSize}
                  onChange={(event) =>
                    patchText({ fontSize: Number(event.target.value) })
                  }
                  className="mt-2.5 w-full accent-ink-charcoal"
                />
              </div>
              <div>
                <p className={LABEL_CLASS}>{t("colour")}</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {SWATCHES.map((swatch) => (
                    <button
                      key={swatch}
                      type="button"
                      aria-label={swatch}
                      aria-pressed={
                        swatch.toLowerCase() === selected.color.toLowerCase()
                      }
                      onClick={() => patchText({ color: swatch })}
                      style={{ backgroundColor: swatch }}
                      className={swatchClass(
                        swatch.toLowerCase() === selected.color.toLowerCase(),
                      )}
                    />
                  ))}
                </div>
              </div>
            </div>
          </>
        )}

        <div>
          <p className={LABEL_CLASS}>{t("background")}</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {SWATCHES.map((swatch) => (
              <button
                key={swatch}
                type="button"
                aria-label={swatch}
                aria-pressed={swatch === background}
                onClick={() => setBackground(swatch)}
                style={{ backgroundColor: swatch }}
                className={swatchClass(swatch === background)}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
