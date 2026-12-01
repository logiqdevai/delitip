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
    <section className="bg-brand-50 px-4 py-16 sm:px-6 lg:py-24">
      <div className="mx-auto max-w-6xl">
        <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{t("title")}</h2>

        <div className="mt-10">
          <h3 className="text-xl font-bold">{t("standsTitle")}</h3>
          <p className="mt-1 text-sm text-zinc-600">{t("standsBody")}</p>
          <ul className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {SHOWN_TEMPLATES.map((template) => (
              <li
                key={template.id}
                className="relative aspect-[349/367] overflow-hidden rounded-xl bg-zinc-900"
              >
                <Image
                  src={template.thumbnailSrc}
                  alt={names(`templateNames.${template.id}`)}
                  fill
                  loading="lazy"
                  sizes="(min-width: 1024px) 18rem, 50vw"
                  className="object-cover"
                />
              </li>
            ))}
          </ul>
        </div>

        {hasDashboardImage() && (
          <div className="mt-14">
            <h3 className="text-xl font-bold">{t("dashboardTitle")}</h3>
            <p className="mt-1 text-sm text-zinc-600">{t("dashboardBody")}</p>
            <div className="relative mt-6 aspect-[16/10] overflow-hidden rounded-2xl border border-ink-charcoal/10 shadow-xl shadow-ink-charcoal/10">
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
