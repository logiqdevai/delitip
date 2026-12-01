import { type FC } from "react";
import { getTranslations } from "next-intl/server";

const STEP_KEYS = ["scan", "tip", "rate"] as const;

export const StartHowItWorks: FC = async () => {
  const t = await getTranslations("start.how");

  return (
    <section className="bg-ink-charcoal px-4 py-16 text-ink-foreground sm:px-6 lg:py-24">
      <div className="mx-auto max-w-6xl">
        <h2 className="text-center text-3xl font-extrabold tracking-tight sm:text-4xl">
          {t("title")}
        </h2>
        <ol className="mt-10 grid gap-4 md:grid-cols-3">
          {STEP_KEYS.map((key, index) => (
            <li key={key} className="rounded-3xl border border-white/10 bg-white/5 p-6">
              <span className="flex size-10 items-center justify-center rounded-full bg-electric-lime font-extrabold text-ink-charcoal">
                {index + 1}
              </span>
              <h3 className="mt-4 text-xl font-bold">{t(`steps.${key}.title`)}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-foreground/70">
                {t(`steps.${key}.body`)}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
};
