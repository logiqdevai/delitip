import { type FC } from "react";
import { getTranslations } from "next-intl/server";

const FAQ_KEYS = ["cost", "staff", "app", "setup", "privacy"] as const;

// Every answer stays visible: on ad traffic the cost and privacy answers should
// be read, not hidden behind a tap. No client JavaScript needed.
export const StartFaq: FC = async () => {
  const t = await getTranslations("start.faq");

  return (
    <section className="px-4 py-16 sm:px-6 lg:py-24">
      <div className="mx-auto max-w-6xl">
        <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">
          {t("title")}
        </h2>
        <dl className="mt-10 grid gap-4 lg:grid-cols-2 lg:gap-5">
          {FAQ_KEYS.map((key) => (
            <div
              key={key}
              className="rounded-3xl border border-forest-line bg-white p-6 lg:p-8 lg:[&:last-child:nth-child(odd)]:col-span-2"
            >
              <dt className="text-xl font-extrabold tracking-tight">
                {t(`items.${key}.question`)}
              </dt>
              <dd className="mt-2 text-base leading-relaxed text-forest-muted">
                {t(`items.${key}.answer`)}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
};
