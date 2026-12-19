import { type FC } from "react";
import { getTranslations } from "next-intl/server";

const BENEFIT_KEYS = ["dashboard", "branded", "noApp", "noHardware"] as const;

export const StartBenefits: FC = async () => {
  const t = await getTranslations("start.benefits");

  return (
    <section className="px-4 py-16 sm:px-6 lg:py-24">
      <div className="mx-auto max-w-6xl">
        <h2 className="max-w-3xl text-3xl font-extrabold tracking-tight text-balance sm:text-4xl lg:text-5xl">
          {t("title")}
        </h2>
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:gap-6">
          {BENEFIT_KEYS.map((key) => (
            <li
              key={key}
              className="rounded-3xl border border-forest-line bg-white p-7 lg:p-10"
            >
              <h3 className="text-2xl font-extrabold tracking-tight">
                {t(`items.${key}.title`)}
              </h3>
              <p className="mt-3 text-base leading-relaxed text-forest-muted">
                {t(`items.${key}.body`)}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};
