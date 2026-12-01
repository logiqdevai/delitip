import { type FC } from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Routes } from "@/routes/routes";
import { SiteConfig } from "@/config/site";

export const StartFooter: FC = async () => {
  const t = await getTranslations("start.footer");

  return (
    <footer className="border-t border-ink-charcoal/10 px-4 py-8 text-sm text-zinc-600 sm:px-6">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-3 sm:flex-row sm:justify-center sm:gap-8">
        <Link href={Routes.legal.privacy} className="hover:text-ink-charcoal">
          {t("privacy")}
        </Link>
        <Link href={Routes.legal.terms} className="hover:text-ink-charcoal">
          {t("terms")}
        </Link>
        <a href={SiteConfig.contactEmailHref} className="hover:text-ink-charcoal">
          {SiteConfig.contactEmail}
        </a>
      </div>
    </footer>
  );
};
