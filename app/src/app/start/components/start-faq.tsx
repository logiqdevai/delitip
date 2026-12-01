import { type FC } from "react";
import { ChevronDown } from "lucide-react";
import { getTranslations } from "next-intl/server";

const FAQ_KEYS = ["cost", "staff", "app", "setup", "privacy"] as const;

// Native <details>: no client JavaScript needed for the accordion.
export const StartFaq: FC = async () => {
  const t = await getTranslations("start.faq");

  return (
    <section className="px-4 py-16 sm:px-6 lg:py-24">
      <div className="mx-auto max-w-3xl">
        <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{t("title")}</h2>
        <div className="mt-8 divide-y divide-ink-charcoal/10 rounded-3xl border border-ink-charcoal/10 bg-white">
          {FAQ_KEYS.map((key) => (
            <details key={key} className="group px-5 py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold [&::-webkit-details-marker]:hidden">
                {t(`items.${key}.question`)}
                <ChevronDown
                  className="size-5 shrink-0 transition group-open:rotate-180"
                  aria-hidden
                />
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-zinc-600">
                {t(`items.${key}.answer`)}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
};
