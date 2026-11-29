import { type FC } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { QR_TEMPLATES } from "@/features/qr-templates/config/qr-templates.config";
import { Routes } from "@/routes/routes";
import { LandingQrMiniEditor } from "./landing-qr-mini-editor";

const SHOWN_TEMPLATES = QR_TEMPLATES.slice(0, 4);
const EDITOR_POINT_KEYS = ["drag", "colours", "print"] as const;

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

              <LandingQrMiniEditor />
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
