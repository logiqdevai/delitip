import { type FC } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { QR_TEMPLATES } from "@/features/qr-templates/config/qr-templates.config";
import { Routes } from "@/routes/routes";

const SHOWN_TEMPLATES = QR_TEMPLATES.slice(0, 4);
const SWATCHES = [
  "#C8F169",
  "#181A1B",
  "#B5654A",
  "#2F5D46",
  "#F3E9D8",
] as const;
const EDITOR_POINT_KEYS = ["drag", "colours", "print"] as const;
const EDITOR_TOOL_KEYS = ["text", "logo", "qr"] as const;

export const LandingQrDesigns: FC = async () => {
  const t = await getTranslations("landing.qrDesigns");
  const names = await getTranslations("dashboard.access.templateEditor");

  return (
    <section id="qr-designs" className="p-3 sm:p-4">
      <div className="rounded-[2rem] bg-brand-50 py-20 sm:rounded-[2.5rem] lg:py-28">
        <div className="mx-auto max-w-7xl px-6">
          <p className="text-xs tracking-[0.2em] text-zinc-500 uppercase">
            {t("eyebrow")}
          </p>
          <h2 className="mt-3 max-w-3xl text-3xl font-extrabold tracking-tight text-ink-charcoal sm:text-4xl lg:text-5xl">
            {t("title")}
          </h2>
          <p className="mt-4 max-w-xl text-sm text-zinc-500 lg:text-[18px]">
            {t("subtitle")}
          </p>

          <div className="mt-12 grid grid-cols-1 gap-10 lg:items-stretch lg:grid-cols-[minmax(0,1fr)_24rem] xl:grid-cols-[minmax(0,1fr)_28rem]">
            <ul className="grid grid-cols-2 gap-4 lg:grid-rows-2">
              {SHOWN_TEMPLATES.map((template) => {
                const name = names(`templateNames.${template.id}`);
                return (
                  <li
                    key={template.id}
                    className="relative aspect-[349/367] overflow-hidden rounded-2xl bg-zinc-900 shadow-xs lg:aspect-auto"
                  >
                    <Image
                      src={template.thumbnailSrc}
                      alt={name}
                      fill
                      sizes="(min-width: 1024px) 25vw, 50vw"
                      className="object-cover"
                    />
                  </li>
                );
              })}
            </ul>

            <div className="flex flex-col gap-8">
              <div>
                <h3 className="text-2xl font-extrabold tracking-tight text-ink-charcoal sm:text-3xl">
                  {t("editor.title")}
                </h3>
                <p className="mt-3 max-w-md text-sm text-zinc-500 lg:text-base">
                  {t("editor.subtitle")}
                </p>
                <ul className="mt-6 space-y-3 text-sm text-zinc-600 lg:text-base">
                  {EDITOR_POINT_KEYS.map((key) => (
                    <li key={key} className="flex gap-3">
                      <span
                        aria-hidden
                        className="font-semibold text-brand-800"
                      >
                        ✦
                      </span>
                      <span>{t(`editor.points.${key}`)}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div
                aria-hidden
                className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl"
              >
                <div className="flex items-center gap-2 border-b border-zinc-100 px-4 py-3">
                  <span className="size-2.5 rounded-full bg-zinc-200" />
                  <span className="size-2.5 rounded-full bg-zinc-200" />
                  <span className="size-2.5 rounded-full bg-zinc-200" />
                  <div className="ml-3 flex gap-1.5">
                    {EDITOR_TOOL_KEYS.map((key, index) => (
                      <span
                        key={key}
                        className={
                          index === 0
                            ? "rounded-full bg-ink-charcoal px-3 py-1 text-[11px] font-semibold text-electric-lime"
                            : "rounded-full bg-zinc-100 px-3 py-1 text-[11px] font-semibold text-zinc-500"
                        }
                      >
                        {t(`editor.tools.${key}`)}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-[1fr_9.5rem] sm:grid-cols-[1fr_11rem]">
                  <div className="flex items-center justify-center bg-zinc-100 p-4 sm:p-6">
                    <div className="relative w-full max-w-[220px]">
                      <div className="relative aspect-[349/367] overflow-hidden rounded-2xl bg-zinc-900 shadow-xs">
                        <Image
                          src={QR_TEMPLATES[0].thumbnailSrc}
                          alt=""
                          fill
                          sizes="220px"
                          className="object-cover"
                        />
                      </div>
                      <div className="absolute inset-x-[22%] top-[34%] h-[17%] rounded-md border-2 border-dashed border-electric-lime">
                        {[
                          "-top-1.5 -left-1.5",
                          "-top-1.5 -right-1.5",
                          "-bottom-1.5 -left-1.5",
                          "-bottom-1.5 -right-1.5",
                        ].map((pos) => (
                          <span
                            key={pos}
                            className={`absolute ${pos} size-2.5 rounded-full border-2 border-electric-lime bg-white`}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="space-y-5 border-l border-zinc-100 p-4">
                    <div>
                      <p className="text-[11px] font-semibold text-zinc-400 uppercase">
                        {t("editor.panel.colour")}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {SWATCHES.map((color, index) => (
                          <span
                            key={color}
                            style={{ backgroundColor: color }}
                            className={
                              index === 0
                                ? "size-6 rounded-full ring-2 ring-ink-charcoal ring-offset-2"
                                : "size-6 rounded-full border border-zinc-200"
                            }
                          />
                        ))}
                      </div>
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold text-zinc-400 uppercase">
                        {t("editor.panel.text")}
                      </p>
                      <p className="mt-2 rounded-lg border border-zinc-200 px-2.5 py-2 text-xs text-ink-charcoal">
                        {t("editor.panel.sample")}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold text-zinc-400 uppercase">
                        {t("editor.panel.size")}
                      </p>
                      <div className="mt-3 h-1.5 rounded-full bg-zinc-100">
                        <div className="h-full w-2/3 rounded-full bg-electric-lime" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <Link
            href={Routes.landing.getStarted}
            className="mt-14 inline-flex items-center gap-2 rounded-xl bg-electric-lime px-7 py-4 font-semibold text-ink-charcoal transition hover:scale-105"
          >
            {t("cta")}
            <ArrowRight className="size-4" strokeWidth={2} />
          </Link>
        </div>
      </div>
    </section>
  );
};
