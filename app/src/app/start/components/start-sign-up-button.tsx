"use client";

import { type FC, type ReactNode, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Routes } from "@/routes/routes";
import { cn } from "@/lib/utils";
import { trackEvent } from "@/lib/analytics/analytics";
import { AnalyticsEvents } from "@/config/constants/analytics-events";
import { readUtmParams, withUtmParams } from "@/lib/utm.utils";

const subscribeToNothing = () => () => {};

type StartSignUpButtonProps = {
  children: ReactNode;
  location: "header" | "hero" | "final";
  size?: "sm" | "lg";
  // "forest" on the cream ground, "lime" on the forest band.
  tone?: "forest" | "lime";
  className?: string;
};

// The one sign-up button of the /start page. It carries every utm_* param of
// the landing URL on to /auth/sign-up and reports the SignupClick event.
export const StartSignUpButton: FC<StartSignUpButtonProps> = ({
  children,
  location,
  size = "lg",
  tone = "forest",
  className,
}) => {
  // Server render and hydration use the plain path; the client then swaps in
  // the link that carries the landing URL's utm_* params.
  const href = useSyncExternalStore(
    subscribeToNothing,
    () => withUtmParams(Routes.auth.sign_up, readUtmParams()),
    () => Routes.auth.sign_up,
  );

  return (
    <Link
      href={href}
      onClick={() => trackEvent(AnalyticsEvents.signupClick, { location })}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full font-bold whitespace-nowrap transition hover:scale-[1.03]",
        tone === "forest"
          ? "bg-forest text-cream hover:bg-forest-ink"
          : "bg-electric-lime text-forest-ink",
        size === "lg" ? "min-h-14 px-8 text-base" : "h-10 px-5 text-sm",
        className,
      )}
    >
      {children}
      {size === "lg" && <ArrowRight className="size-4" strokeWidth={2} />}
    </Link>
  );
};
