import { type FC } from "react";
import { getTranslations } from "next-intl/server";

const STEP_KEYS = ["scan", "tip", "rate"] as const;

export const StartHowItWorks: FC = async () => {
  const t = await getTranslations("start.how");

  return (
    <section className="border-y border-forest-line bg-white px-4 py-16 sm:px-6 lg:py-24">
      <div className="mx-auto max-w-6xl">
        <h2 className="text-center text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">
          {t("title")}
        </h2>
        <ol className="mt-10 grid gap-4 md:grid-cols-3 lg:gap-6">
          {STEP_KEYS.map((key, index) => (
            <li key={key} className="rounded-3xl bg-cream p-7 lg:p-9">
              <span className="flex size-11 items-center justify-center rounded-full bg-forest text-lg font-extrabold text-cream">
                {index + 1}
              </span>
              <h3 className="mt-4 text-2xl font-extrabold tracking-tight">
                {t(`steps.${key}.title`)}
              </h3>
              <p className="mt-3 text-base leading-relaxed text-forest-muted">
                {t(`steps.${key}.body`)}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
};
