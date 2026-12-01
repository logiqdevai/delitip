import { type FC } from "react";
import { getTranslations } from "next-intl/server";
import { BrandMark } from "@/components/brand/brand-mark";
import { StartSignUpButton } from "./start-sign-up-button";

// Logo and one sign-up button only: no site navigation on ad traffic.
export const StartHeader: FC = async () => {
  const t = await getTranslations("start.header");

  return (
    <header className="sticky top-0 z-40 border-b border-ink-charcoal/10 bg-paper-offwhite/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <span className="flex items-center gap-2 font-bold">
          <BrandMark size="sm" />
          <span>{t("homeLabel")}</span>
        </span>
        <StartSignUpButton location="header" size="sm">
          {t("signUp")}
        </StartSignUpButton>
      </div>
    </header>
  );
};
