"use client";

import {
  createContext,
  type FC,
  type ReactNode,
  useContext,
  useMemo,
  useState,
} from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  ConfirmationDialog,
  useConfirmationDialog,
} from "@/components/ui/confirmation-dialog";
import { IbanPayoutAccountDialog } from "@/components/payments/iban-payout-account-dialog";
import { usePayoutPolicy } from "@/features/app-config/hooks/use-app-config";
import { useCurrentEmployee } from "@/features/employees/hooks/use-employees";
import { useEmployeeTips } from "@/features/tips/hooks/use-tips";
import {
  useCreateMyPayoutAccount,
  useMyPayoutAccount,
  useRefreshMyPayoutAccountStatus,
} from "@/features/payout-accounts/hooks/use-payout-accounts";
import { PayoutAccountStatusFormOptions } from "@/config/constants/dropdowns/payments/payout-account-status-form.options";
import { useDropdownLabel } from "@/hooks/use-dropdown-options";
import { formatMoney } from "@/lib/money";

const BALANCE_QUERY = { limit: 200 };

interface EmployeeCashOutContextValue {
  balanceMinor: number;
  formattedBalance: string;
  isBalancePending: boolean;
  openCashOut: () => void;
}

const EmployeeCashOutContext =
  createContext<EmployeeCashOutContextValue | null>(null);

export const useEmployeeCashOut = () => {
  const context = useContext(EmployeeCashOutContext);
  if (!context) {
    throw new Error(
      "useEmployeeCashOut must be used within EmployeeCashOutProvider",
    );
  }
  return context;
};

interface EmployeeCashOutProviderProps {
  children: ReactNode;
}

export const EmployeeCashOutProvider: FC<EmployeeCashOutProviderProps> = ({
  children,
}) => {
  const t = useTranslations("employee.cashOut");
  const locale = useLocale();
  const dropdownLabel = useDropdownLabel();
  const { employeeId, store } = useCurrentEmployee();
  const tipsQuery = useEmployeeTips(employeeId ?? "", BALANCE_QUERY);
  // Tips are paid to the Store, which hands staff their share itself, so
  // employees never link a bank account while this is on.
  const storeOnly = usePayoutPolicy().data?.tip_payouts_store_only ?? true;
  const payoutAccountQuery = useMyPayoutAccount(!!employeeId && !storeOnly);
  const createPayoutAccount = useCreateMyPayoutAccount();
  const refreshStatus = useRefreshMyPayoutAccountStatus();
  const infoDialog = useConfirmationDialog();
  const [formOpen, setFormOpen] = useState(false);

  const currency = store?.currency ?? "EUR";
  const balanceMinor = (tipsQuery.data?.data ?? [])
    .filter((distribution) => distribution.payout_status === "PENDING")
    .reduce((sum, distribution) => sum + distribution.amount, 0);
  const formattedBalance = formatMoney(balanceMinor, currency, locale);

  const account = payoutAccountQuery.data;
  const isPayoutActive = account?.status === "ACTIVE";
  const isPayoutPending = account?.status === "PENDING";

  const value = useMemo(
    () => ({
      balanceMinor,
      formattedBalance,
      isBalancePending: tipsQuery.isPending,
      openCashOut: () => {
        if (storeOnly) return;
        if (!account) {
          setFormOpen(true);
        } else {
          infoDialog.openDialog();
        }
      },
    }),
    [
      balanceMinor,
      formattedBalance,
      tipsQuery.isPending,
      account,
      infoDialog,
      storeOnly,
    ],
  );

  return (
    <EmployeeCashOutContext.Provider value={value}>
      {children}

      <ConfirmationDialog
        state={infoDialog}
        variant="default"
        title={isPayoutActive ? t("balanceTitle") : t("statusTitle")}
        description={
          isPayoutActive
            ? t("balanceDescription", { amount: formattedBalance })
            : t("statusDescription", {
                status: dropdownLabel(
                  PayoutAccountStatusFormOptions,
                  account?.status ?? "PENDING",
                ),
              })
        }
        confirmLabel={isPayoutPending ? t("checkStatus") : t("gotIt")}
        cancelLabel={t("close")}
        isPending={refreshStatus.isPending}
        onConfirm={async () => {
          if (isPayoutPending) {
            await refreshStatus.mutateAsync();
          }
        }}
      />

      <IbanPayoutAccountDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        title={t("linkTitle")}
        description={t("linkDescription")}
        mutation={createPayoutAccount}
      />
    </EmployeeCashOutContext.Provider>
  );
};
