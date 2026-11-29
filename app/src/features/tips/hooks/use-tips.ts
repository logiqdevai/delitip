import { trackEvent } from "@/lib/analytics/analytics";
import { AnalyticsEvents } from "@/config/constants/analytics-events";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import {
  createPublicTip,
  exportStoreTipsCsv,
  getPublicTipStatus,
  getTip,
  listAdminTips,
  listEmployeeTips,
  listStoreTips,
  reconcilePayments,
} from "@/features/tips/services/tips.services";
import {
  TipStatuses,
  type AdminTipsQuery,
  type CreatePublicTipPayload,
  type TipsExportQuery,
  type TipsQuery,
} from "@/features/tips/interfaces/tips.interfaces";
import { toast } from "@/components/ui/toast";
import { getErrorMessage } from "@/lib/api-error";
import { getTrackingContext } from "@/lib/analytics/analytics";

export const tipsQueryKeys = {
  root: ["tips"] as const,
  storeList: (storeId: string, query?: TipsQuery) =>
    ["tips", "store", storeId, query] as const,
  employeeList: (employeeId: string, query?: TipsQuery) =>
    ["tips", "employee", employeeId, query] as const,
  detail: (id: string) => ["tip", id] as const,
  adminList: (query?: AdminTipsQuery) => ["tips", "admin", query] as const,
  publicStatus: (id: string) => ["public-tip-status", id] as const,
};

const TIP_STATUS_POLL_INTERVAL_MS = 1500;
const NON_TERMINAL_TIP_STATUSES: string[] = [
  TipStatuses.PENDING,
  TipStatuses.CREATED,
  TipStatuses.PROCESSING,
];

export const useStoreTips = (storeId: string, query?: TipsQuery) => {
  return useQuery({
    queryKey: tipsQueryKeys.storeList(storeId, query),
    queryFn: () => listStoreTips(storeId, query),
    enabled: !!storeId,
  });
};

export const useExportStoreTipsCsv = () => {
  const t = useTranslations("dashboard.money.toasts");
  return useMutation({
    mutationFn: ({
      storeId,
      query,
    }: {
      storeId: string;
      query?: TipsExportQuery;
    }) => exportStoreTipsCsv(storeId, query),
    onSuccess: () => {
      trackEvent(AnalyticsEvents.tipsExported);
      toast.add({
        title: t("tips.exportedTitle"),
        description: t("tips.exportedDescription"),
        type: "success",
      });
    },
    onError: (error: Error) => {
      toast.add({
        title: t("tips.exportFailed"),
        description: getErrorMessage(error),
        type: "error",
      });
    },
  });
};

export const useEmployeeTips = (employeeId: string, query?: TipsQuery) => {
  return useQuery({
    queryKey: tipsQueryKeys.employeeList(employeeId, query),
    queryFn: () => listEmployeeTips(employeeId, query),
    enabled: !!employeeId,
  });
};

export const useTip = (id: string) => {
  return useQuery({
    queryKey: tipsQueryKeys.detail(id),
    queryFn: () => getTip(id),
    enabled: !!id,
  });
};

export const useAdminTips = (query?: AdminTipsQuery) => {
  return useQuery({
    queryKey: tipsQueryKeys.adminList(query),
    queryFn: () => listAdminTips(query),
  });
};

export const useReconcilePayments = () => {
  const t = useTranslations("dashboard.money.toasts");
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: reconcilePayments,
    onSuccess: ({ corrected }) => {
      trackEvent(AnalyticsEvents.adminPaymentsReconciled, { corrected });
      void queryClient.invalidateQueries({ queryKey: tipsQueryKeys.root });
      toast.add({
        title: t("tips.reconciledTitle"),
        description:
          corrected > 0
            ? t("tips.reconciledCorrected", { count: corrected })
            : t("tips.reconciledNone"),
        type: "success",
      });
    },
    onError: (error: Error) => {
      toast.add({
        title: t("tips.reconcileFailed"),
        description: getErrorMessage(error),
        type: "error",
      });
    },
  });
};

export const useCreatePublicTip = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreatePublicTipPayload) =>
      createPublicTip({ tracking: getTrackingContext(), ...payload }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: tipsQueryKeys.root });
    },
  });
};

// Short-poll for the checkout-return flow: keeps refetching while the tip
// is still CREATED/PROCESSING, stops once it reaches a terminal status.
export const usePublicTipStatus = (tipId: string | null) => {
  return useQuery({
    queryKey: tipsQueryKeys.publicStatus(tipId ?? ""),
    queryFn: () => getPublicTipStatus(tipId!),
    enabled: !!tipId,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (!status || NON_TERMINAL_TIP_STATUSES.includes(status)) {
        return TIP_STATUS_POLL_INTERVAL_MS;
      }
      return false;
    },
  });
};
