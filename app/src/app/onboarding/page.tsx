"use client";

import { type FC, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { DetailSkeleton } from "@/components/ui/detail-skeleton";
import { OnboardingBusinessForm } from "@/app/onboarding/components/onboarding-business-form";
import { OnboardingShell } from "@/app/onboarding/components/onboarding-shell";
import { useMyOrganizations } from "@/features/organizations/hooks/use-organizations";
import {
  Currencies,
  StoreIndustries,
  type Store,
} from "@/features/stores/interfaces/stores.interfaces";
import type { Organization } from "@/features/organizations/interfaces/organizations.interfaces";
import type { BusinessSetupFormData } from "@/features/stores/validation-schemas/stores.schema";
import { TeamSizes } from "@/config/constants/dropdowns/businesses/team-size-form.options";
import { useAuthHydrated } from "@/hooks/use-auth-hydrated";
import { Routes } from "@/routes/routes";
import { useAuthStore } from "@/stores/auth.store";
import { getErrorMessage } from "@/lib/api-error";

const DEFAULT_TIMEZONE = "Europe/Athens";

const buildDefaults = (
  store?: Store | null,
  organization?: Organization | null,
): BusinessSetupFormData => {
  return {
    name: store?.name ?? "",
    industry: store?.industry ?? StoreIndustries.RESTAURANT,
    teamSize: TeamSizes.MEDIUM,
    timezone:
      store?.timezone && store.timezone !== "UTC"
        ? store.timezone
        : DEFAULT_TIMEZONE,
    currency: store?.currency ?? Currencies.EUR,
    address_line: store?.address_line ?? "",
    city: store?.city ?? "",
    country: store?.country ?? "",
    postal_code: store?.postal_code ?? "",
    doy: organization?.doy ?? "",
  };
};

const OnboardingPage: FC = () => {
  const t = useTranslations("onboarding.page");
  const router = useRouter();
  const hydrated = useAuthHydrated();
  const accessToken = useAuthStore((state) => state.accessToken);
  const organizationsQuery = useMyOrganizations(hydrated && !!accessToken);

  const membership = organizationsQuery.data?.[0];
  const organization = membership?.organization;
  const existingStore = organization?.stores?.[0] ?? null;

  const defaults = useMemo(
    () => buildDefaults(existingStore, organization),
    [existingStore, organization],
  );

  const context = {
    organizationId: organization?.id,
    storeId: existingStore?.id,
  };

  const goDashboard = () => {
    router.push(Routes.dashboard.gettingStarted);
  };

  return (
    <OnboardingShell>
      {organizationsQuery.isPending ? (
        <DetailSkeleton fieldCount={5} />
      ) : organizationsQuery.isError ? (
        <div className="space-y-3">
          <h1 className="text-2xl font-bold tracking-tight text-ink-charcoal">
            {t("loadError")}
          </h1>
          <p className="text-sm text-zinc-500">
            {getErrorMessage(organizationsQuery.error)}
          </p>
        </div>
      ) : (
        <OnboardingBusinessForm
          key={`${context.organizationId ?? "new"}-${context.storeId ?? "none"}`}
          defaultValues={defaults}
          context={context}
          onCompleted={goDashboard}
        />
      )}
    </OnboardingShell>
  );
};

export default OnboardingPage;
