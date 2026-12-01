import { type FC } from "react";
import { BarChart3, Palette, Smartphone, Plug } from "lucide-react";
import { getTranslations } from "next-intl/server";

const BENEFITS = [
  { key: "dashboard", Icon: BarChart3 },
  { key: "branded", Icon: Palette },
  { key: "noApp", Icon: Smartphone },
  { key: "noHardware", Icon: Plug },
] as const;

export const StartBenefits: FC = async () => {
  const t = await getTranslations("start.benefits");

  return (
    <section className="px-4 py-16 sm:px-6 lg:py-24">
      <div className="mx-auto max-w-6xl">
        <h2 className="max-w-2xl text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">
          {t("title")}
        </h2>
        <ul className="mt-10 grid gap-4 sm:grid-cols-2">
          {BENEFITS.map(({ key, Icon }) => (
            <li key={key} className="rounded-3xl border border-ink-charcoal/10 bg-white p-6">
              <span className="flex size-11 items-center justify-center rounded-xl bg-electric-lime text-ink-charcoal">
                <Icon className="size-5" strokeWidth={2} aria-hidden />
              </span>
              <h3 className="mt-4 text-lg font-bold">{t(`items.${key}.title`)}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-zinc-600">
                {t(`items.${key}.body`)}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};
