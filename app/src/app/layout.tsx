import type { Metadata, Viewport } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import { TooltipProvider } from "@/components/ui/tooltip";
import { environments } from "@/config/environments";
import { I18nRuntimeBridge } from "@/components/i18n/i18n-runtime-bridge";
import { AnalyticsProvider } from "@/components/providers/analytics-provider";
import { Manrope } from "next/font/google";
import { Providers } from "./providers";
import "./globals.css";

// Self-hosted by next/font: no render-blocking request to Google Fonts.
const manrope = Manrope({
  subsets: ["latin", "greek"],
  variable: "--font-manrope",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(environments.siteUrl),
  title: "delitip - Reward great service. Digital Tipping & Employee Feedback",
  description:
    "delitip is the modern digital tipping and employee feedback platform for restaurants, cafés, bars, hotels, and salons.",
  twitter: {
    card: "summary_large_image",
  },
  // Meta Business domain verification.
  other: {
    "facebook-domain-verification": "ges8u5qctmax8en7j0uzr8v1m25ol3",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#C8F169" },
    { media: "(prefers-color-scheme: dark)", color: "#181A1B" },
  ],
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();

  return (
    <html lang={locale} data-scroll-behavior="smooth" className={`${manrope.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-paper-offwhite text-ink-charcoal">
        <AnalyticsProvider />
        <NextIntlClientProvider>
          <I18nRuntimeBridge />
          <Providers>
            <TooltipProvider>{children}</TooltipProvider>
          </Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
