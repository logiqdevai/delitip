"use client";

import { type FC, useState } from "react";
import { QrCode } from "lucide-react";
import { useTranslations } from "next-intl";
import { getReadableTextColor } from "@/lib/color";
import { cn } from "@/lib/utils";

const SWATCHES = [
  "#C8F169",
  "#181A1B",
  "#B5654A",
  "#2F5D46",
  "#F3E9D8",
] as const;
const MIN_SIZE = 16;
const MAX_SIZE = 40;
const DEFAULT_SIZE = 26;
const MAX_TEXT_LENGTH = 40;

export const LandingQrMiniEditor: FC = () => {
  const t = useTranslations("landing.qrDesigns.editor.panel");
  const [color, setColor] = useState<string>(SWATCHES[0]);
  const [text, setText] = useState(t("sample"));
  const [size, setSize] = useState(DEFAULT_SIZE);
  const textColor = getReadableTextColor(color);

  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl">
      <div className="flex items-center gap-2 border-b border-zinc-100 px-4 py-3">
        <span className="size-2.5 rounded-full bg-zinc-200" />
        <span className="size-2.5 rounded-full bg-zinc-200" />
        <span className="size-2.5 rounded-full bg-zinc-200" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_11rem]">
        <div className="flex items-center justify-center bg-zinc-100 p-4 sm:p-6">
          <div
            style={{ backgroundColor: color, color: textColor }}
            className="flex aspect-[349/367] w-full max-w-[240px] flex-col items-center justify-center gap-4 rounded-2xl p-5 text-center shadow-md transition-colors"
          >
            <p
              style={{ fontSize: `${size}px` }}
              className="max-w-full font-serif leading-tight font-bold break-words"
            >
              {text || " "}
            </p>
            <div className="rounded-xl bg-white p-2.5 text-ink-charcoal">
              <QrCode className="size-16" strokeWidth={1.5} />
            </div>
          </div>
        </div>

        <div className="space-y-5 border-t border-zinc-100 p-4 sm:border-t-0 sm:border-l">
          <div>
            <p className="text-[11px] font-semibold text-zinc-400 uppercase">
              {t("colour")}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  aria-label={swatch}
                  aria-pressed={swatch === color}
                  onClick={() => setColor(swatch)}
                  style={{ backgroundColor: swatch }}
                  className={cn(
                    "size-6 rounded-full border border-zinc-200 transition hover:scale-110",
                    swatch === color &&
                      "ring-2 ring-ink-charcoal ring-offset-2",
                  )}
                />
              ))}
            </div>
          </div>
          <div>
            <label
              htmlFor="landing-qr-text"
              className="text-[11px] font-semibold text-zinc-400 uppercase"
            >
              {t("text")}
            </label>
            <input
              id="landing-qr-text"
              type="text"
              value={text}
              maxLength={MAX_TEXT_LENGTH}
              onChange={(event) => setText(event.target.value)}
              className="mt-2 w-full rounded-lg border border-zinc-200 px-2.5 py-2 text-base text-ink-charcoal outline-none focus:border-ink-charcoal sm:text-xs"
            />
          </div>
          <div>
            <label
              htmlFor="landing-qr-size"
              className="text-[11px] font-semibold text-zinc-400 uppercase"
            >
              {t("size")}
            </label>
            <input
              id="landing-qr-size"
              type="range"
              min={MIN_SIZE}
              max={MAX_SIZE}
              value={size}
              onChange={(event) => setSize(Number(event.target.value))}
              className="mt-3 w-full accent-ink-charcoal"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
