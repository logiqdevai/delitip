import { type FC } from "react";
import { existsSync } from "node:fs";
import { join } from "node:path";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { QR_TEMPLATES } from "@/features/qr-templates/config/qr-templates.config";

const SHOWN_TEMPLATES = QR_TEMPLATES.slice(0, 4);

// Real dashboard screenshot (WebP, 16:10). Drop it at this path to show it;
// the block stays hidden until then, so the page never shows made-up data.
const DASHBOARD_IMAGE = "/start/dashboard.webp";
const hasDashboardImage = () =>
  existsSync(join(process.cwd(), "public", DASHBOARD_IMAGE));

export const StartProductVisuals: FC = async () => {
  const t = await getTranslations("start.visuals");
  const names = await getTranslations("dashboard.access.templateEditor");

  return (
    <section className="bg-sage px-4 py-16 sm:px-6 lg:py-24">
      <div className="mx-auto max-w-6xl">
        <p className="text-sm font-bold tracking-widest text-forest uppercase">{t("title")}</p>
        <h2 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">
          {t("standsTitle")}
        </h2>
        <p className="mt-3 max-w-2xl text-lg text-forest-muted">{t("standsBody")}</p>
        <ul className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-4 lg:gap-6">
          {SHOWN_TEMPLATES.map((template) => {
            const name = names(`templateNames.${template.id}`);
            return (
              <li key={template.id}>
                <div className="relative aspect-[349/367] overflow-hidden rounded-3xl bg-zinc-900">
                  <Image
                    src={template.thumbnailSrc}
                    alt={name}
                    fill
                    loading="lazy"
                    sizes="(min-width: 1024px) 18rem, 50vw"
                    className="object-cover"
                  />
                </div>
                <p className="mt-3 text-base font-bold">{name}</p>
              </li>
            );
          })}
        </ul>

        {hasDashboardImage() && (
          <div className="mt-16">
            <h3 className="text-2xl font-extrabold tracking-tight">{t("dashboardTitle")}</h3>
            <p className="mt-2 text-base text-forest-muted">{t("dashboardBody")}</p>
            <div className="relative mt-6 aspect-[16/10] overflow-hidden rounded-3xl border border-forest-line shadow-xl shadow-forest-ink/10">
              <Image
                src={DASHBOARD_IMAGE}
                alt={t("dashboardAlt")}
                fill
                loading="lazy"
                sizes="(min-width: 1152px) 72rem, 100vw"
                className="object-cover object-top"
              />
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
