"use client";

import { type FC } from "react";
import { useTranslations } from "next-intl";
import { Languages } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTemplateEditor } from "@/app/dashboard/access/components/qr-templates/template-editor/template-editor-provider";
import {
  TEMPLATE_LOCALES,
  toTemplateLocale,
  type TemplateLocale,
} from "@/features/qr-templates/config/qr-template-copy";

// Each language is named in itself, so it is readable whichever language the
// dashboard is currently in.
const LANGUAGE_NAMES: Record<TemplateLocale, string> = {
  en: "English",
  el: "Ελληνικά",
};

/** Language of the text printed on the stand, independent of the app language. */
export const TemplateLanguageSelect: FC = () => {
  const t = useTranslations("dashboard.access.templateEditor");
  const { contentLocale, setContentLocale } = useTemplateEditor();

  return (
    <div className="flex items-center gap-1.5">
      <Languages className="size-3.5 text-zinc-500" aria-hidden />
      <Select
        items={TEMPLATE_LOCALES.map((locale) => ({
          label: LANGUAGE_NAMES[locale],
          value: locale,
        }))}
        value={contentLocale}
        onValueChange={(value) => {
          if (typeof value === "string") setContentLocale(toTemplateLocale(value));
        }}
      >
        <SelectTrigger size="sm" className="w-32" aria-label={t("language")}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {TEMPLATE_LOCALES.map((locale) => (
              <SelectItem key={locale} value={locale}>
                {LANGUAGE_NAMES[locale]}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  );
};
