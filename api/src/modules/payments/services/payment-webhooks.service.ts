import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DistributionPayoutMode,
  DistributionRecipientType,
  Prisma,
  PayoutExecutionStatus,
  PayoutRequestStatus,
  PayoutStatus,
  SettlementStatus,
  TipStatus,
} from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AnalyticsDispatcherService } from '@/integrations/analytics/services/analytics-dispatcher.service';
import { AnalyticsEventNames } from '@/integrations/analytics/constants/analytics-events.constants';
import {
  parseTrackingContext,
  trackingContextToUserData,
} from '@/integrations/analytics/utils/tracking-context.utils';
import { TipsService } from '@/modules/tips/services/tips.service';
import { VivaTransactionsService } from '@/integrations/viva/services/viva-transactions.service';
import { VivaTransaction } from '@/integrations/viva/interfaces/viva-transactions.interface';
import { PlatformFinanceConfig } from '@/shared/config/platform-finance/platform-finance.config';
import { PayoutAccountsService } from '@/modules/payout-accounts/payout-accounts.service';
import {
  calculateTipDistribution,
  RuleRecipientInput,
} from '@/shared/utils/distribution/distribution-calculator.util';
import { VivaWebhookPayloadDto } from '../dto/viva-webhook-payload.dto';
import {
  VIVA_ACCOUNT_TRANSACTION_SUBTYPE_TRANSFER_REVERSAL,
  VIVA_TRANSACTION_STATUS_SUCCESS,
  VivaWebhookEventTypeId,
} from '../interfaces/viva-webhook-event-types.interface';
import {
  currencyFromIsoNumeric,
  isVivaFeeDebit,
  parseVivaBillingPeriod,
  vivaFeeCategory,
} from '../utils/viva-provider-fees.utils';

// How long an errored bank-transfer webhook keeps being retried by the
// reconciliation sweep before it's left for an admin to look at.
const BANK_TRANSFER_EVENT_RETRY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

@Injectable()
export class PaymentWebhooksService {
  private readonly logger = new Logger(PaymentWebhooksService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly vivaTransactions: VivaTransactionsService,
    private readonly platformFinanceConfig: PlatformFinanceConfig,
    private readonly tipsService: TipsService,
    private readonly payoutAccountsService: PayoutAccountsService,
    private readonly configService: ConfigService,
    private readonly analytics: AnalyticsDispatcherService,
  ) {}

  async process(payload: VivaWebhookPayloadDto): Promise<void> {
    let event;
    try {
      event = await this.prisma.webhookEvent.create({
        data: {
          message_id: payload.MessageId,
          event_type_id: payload.EventTypeId,
          payload: payload as unknown as Prisma.InputJsonValue,
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        // Already recorded — Viva's at-least-once delivery (up to 24 hourly
        // retries) means this is expected, not an error.
        return;
      }
      throw error;
    }

    try {
      await this.dispatch(payload);
      await this.prisma.webhookEvent.update({
        where: { id: event.id },
        data: { processed_at: new Date() },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Webhook processing failed for ${payload.MessageId}: ${message}`);
      await this.prisma.webhookEvent.update({
        where: { id: event.id },
        data: { processing_error: message },
      });
    }
  }

  // Re-runs bank-transfer webhooks (769, 2054) that errored, e.g. a 769 that
  // landed before payouts.service saved provider_transfer_id, or a reversal
  // whose 769 hadn't been recorded yet. Viva won't redeliver them (we
  // answered 200), so the reconciliation sweep calls this. Oldest first, so a
  // 769 is applied before the reversal that depends on it.
  async retryFailedBankTransferEvents(): Promise<{ recovered: number }> {
    const events = await this.prisma.webhookEvent.findMany({
      where: {
        processed_at: null,
        processing_error: { not: null },
        event_type_id: {
          in: [
            VivaWebhookEventTypeId.COMMAND_BANK_TRANSFER_EXECUTED,
            VivaWebhookEventTypeId.ACCOUNT_TRANSACTION_CREATED,
          ],
        },
        created_at: { gt: new Date(Date.now() - BANK_TRANSFER_EVENT_RETRY_WINDOW_MS) },
      },
      orderBy: { created_at: 'asc' },
    });

    let recovered = 0;
    for (const event of events) {
      try {
        await this.dispatch(event.payload as unknown as VivaWebhookPayloadDto);
        await this.prisma.webhookEvent.update({
          where: { id: event.id },
          data: { processed_at: new Date(), processing_error: null },
        });
        recovered += 1;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await this.prisma.webhookEvent.update({ where: { id: event.id }, data: { processing_error: message } });
      }
    }
    return { recovered };
  }

  private async dispatch(payload: VivaWebhookPayloadDto): Promise<void> {
    switch (payload.EventTypeId) {
      case VivaWebhookEventTypeId.TRANSACTION_PAYMENT_CREATED:
        return this.handlePaymentCreated(payload.EventData);
      case VivaWebhookEventTypeId.TRANSACTION_FAILED:
        return this.handleTransactionFailed(payload.EventData);
      case VivaWebhookEventTypeId.TRANSACTION_PRICE_CALCULATED:
        return this.handlePriceCalculated(payload.EventData);
      case VivaWebhookEventTypeId.TRANSACTION_REVERSAL_CREATED:
        return this.handleReversalCreated(payload.EventData);
      case VivaWebhookEventTypeId.COMMAND_BANK_TRANSFER_EXECUTED:
        return this.handleBankTransferExecuted(payload.EventData);
      case VivaWebhookEventTypeId.COMMAND_BANK_TRANSFER_CREATED:
        return this.handleBankTransferCreated(payload.EventData);
      case VivaWebhookEventTypeId.ACCOUNT_TRANSACTION_CREATED:
        return this.handleAccountTransactionCreated(payload.EventData);
      case VivaWebhookEventTypeId.ORDER_UPDATED:
        return this.handleOrderUpdated(payload.EventData);
      case VivaWebhookEventTypeId.ACCOUNT_CONNECTED:
      case VivaWebhookEventTypeId.ACCOUNT_VERIFICATION_STATUS_CHANGED:
        return this.handleConnectedAccountStatusChanged(payload.EventData);
      case VivaWebhookEventTypeId.TRANSFER_CREATED:
        return this.handleConnectedAccountTransferCreated(payload.EventData);
      default:
        this.logger.log(`Unhandled Viva webhook EventTypeId ${payload.EventTypeId}`);
        return;
    }
  }

  private extractTransactionId(eventData?: Record<string, unknown>): string | undefined {
    if (!eventData) return undefined;
    const candidate = eventData.TransactionId ?? eventData.transactionId ?? eventData.Id;
    return typeof candidate === 'string' ? candidate : undefined;
  }

  private async handlePaymentCreated(eventData?: Record<string, unknown>): Promise<void> {
    const transactionId = this.extractTransactionId(eventData);
    if (!transactionId) {
      this.logger.warn('Payment-created webhook missing TransactionId in EventData');
      return;
    }

    // Never trust the webhook payload for the actual state transition —
    // Viva's own docs require re-fetching the transaction server-side.
    const transaction = await this.vivaTransactions.getTransaction(transactionId);
    await this.applyVerifiedTransaction(transaction, transactionId);
  }

  // Shared by the 1796 webhook handler and the reconciliation sweep — both
  // must apply the exact same verified-success logic. `providerTransactionId`
  // is Viva's transaction GUID: the GET response doesn't echo it back, and
  // the reconciliation sweep (order lookup) never has it.
  async applyVerifiedTransaction(transaction: VivaTransaction, providerTransactionId?: string): Promise<void> {
    const tipId = transaction.merchantTrns;
    if (!tipId) {
      this.logger.warn('Verified Viva transaction has no merchantTrns to match against a Tip');
      return;
    }

    const tip = await this.prisma.tip.findUnique({
      where: { id: tipId },
      include: { payment_transaction: true },
    });

    if (!tip || !tip.payment_transaction) {
      this.logger.warn(`No Tip/PaymentTransaction found for merchantTrns=${tipId}`);
      return;
    }

    if (tip.status === TipStatus.COMPLETED) {
      // Already applied (e.g. webhook + reconciliation sweep raced) — no-op.
      return;
    }

    if (transaction.statusId !== VIVA_TRANSACTION_STATUS_SUCCESS) {
      this.logger.warn(`Transaction ${transaction.orderCode} statusId=${transaction.statusId} is not a success state`);
      return;
    }

    // `GET /checkout/v2/transactions/{id}` reports amount in major currency
    // units (e.g. 20.00 for a €20.00 tip), unlike the minor-unit amount we
    // send when creating the order — confirmed against Viva's real response,
    // not just its docs. Every other VivaTransaction producer (the
    // reconciliation sweep's order-derived fallback included) must supply
    // major units here too, since this is the one place the conversion happens.
    const amountMinorUnits =
      transaction.amount !== undefined ? Math.round(transaction.amount * 100) : undefined;

    if (amountMinorUnits !== tip.payment_transaction.gross_amount) {
      this.logger.error(
        `Amount mismatch for tip ${tip.id}: expected ${tip.payment_transaction.gross_amount}, Viva reports ${transaction.amount} (${amountMinorUnits} minor units)`,
      );
      return;
    }

    const selectedEmployeeIds = Array.isArray(tip.selected_employee_ids)
      ? (tip.selected_employee_ids as unknown[]).filter((id): id is string => typeof id === 'string')
      : tip.employee_id
        ? [tip.employee_id]
        : [];

    const rule = tip.distribution_rule_id
      ? await this.prisma.distributionRule.findUnique({
          where: { id: tip.distribution_rule_id },
          include: { recipients: true },
        })
      : null;

    const recipients: RuleRecipientInput[] = (rule?.recipients ?? []).map((r) => ({
      recipient_type: r.recipient_type,
      employee_id: r.employee_id,
      percentage: Number(r.percentage),
      sort_order: r.sort_order,
    }));

    // Frozen onto every distribution below, for the same reason the percentage
    // is: the rule can be edited later, and only rows still pending are ever
    // re-routed. No rule at all means nothing was configured to pool, so DIRECT.
    // While tips are store-only, every share is pooled to the Store whatever the
    // rule says; the rule itself is left untouched, so turning the setting off
    // restores each rule's configured behaviour for future tips.
    const storeOnly = await this.platformFinanceConfig.isTipPayoutsStoreOnly();
    const payoutMode = storeOnly
      ? DistributionPayoutMode.VIA_STORE
      : (rule?.payout_mode ?? DistributionPayoutMode.DIRECT);

    const grossAmount = tip.payment_transaction.gross_amount;
    const tipAmount = tip.payment_transaction.tip_amount;
    const commissionAmount = tip.payment_transaction.commission_amount;
    const processorFeePercentageUsed = await this.platformFinanceConfig.getProcessorFeeEstimatePercentage();
    const processorFeeFixedAmount = await this.platformFinanceConfig.getProcessorFeeEstimateFixedAmount();
    // Estimated against grossAmount (VAT-inclusive) since that's the actual
    // amount Viva processes on the card — VAT is charged its own cut too.
    const processorFeeEstimated =
      Math.round((grossAmount * processorFeePercentageUsed) / 100) + processorFeeFixedAmount;
    // The 1799 can land before this runs and has then already confirmed the
    // real fee — keep it rather than overwriting it with the estimate.
    const alreadyConfirmed =
      tip.payment_transaction.processor_fee_confirmed &&
      tip.payment_transaction.processor_fee_confirmed_amount != null;
    const processorFee = alreadyConfirmed
      ? tip.payment_transaction.processor_fee_confirmed_amount!
      : processorFeeEstimated;
    const paymentFeePercentage = Math.round(((processorFee / grossAmount) * 100) * 100) / 100;
    const totalFeeAmount = commissionAmount + processorFee;
    const totalFeePercentage = Math.round(((totalFeeAmount / grossAmount) * 100) * 100) / 100;
    // Both rates on the tip base (platform_fee_percentage is already
    // commission / tip), so they add up like the amounts do even with VAT.
    const totalFeePercentageSum =
      Math.round((Number(tip.payment_transaction.platform_fee_percentage) + (processorFee / tipAmount) * 100) * 100) / 100;
    // Based on tipAmount, not grossAmount — vat_amount is retained by the
    // platform in full and must never leak into the store/employee split.
    const netDistributableAmount = Math.max(tipAmount - totalFeeAmount, 0);

    const distributionLines = calculateTipDistribution(recipients, selectedEmployeeIds, netDistributableAmount);

    // Staging's Viva demo environment doesn't reliably send the 1799
    // price-calculated webhook, so fees would stay unconfirmed forever and
    // block payouts. There, the estimate is treated as the confirmed fee.
    const autoConfirmFee = !alreadyConfirmed && this.configService.get<string>('NODE_ENV') === 'staging';

    await this.prisma.$transaction(async (tx) => {
      await tx.tip.update({
        where: { id: tip.id },
        data: {
          status: TipStatus.COMPLETED,
          paid_at: new Date(),
          payment_reference: transaction.authorizationId ?? String(transaction.orderCode ?? ''),
        },
      });

      await tx.paymentTransaction.update({
        where: { id: tip.payment_transaction!.id },
        data: {
          provider_transaction_id: providerTransactionId,
          provider_authorization_id: transaction.authorizationId,
          status: 'SUCCEEDED',
          confirmed_at: new Date(),
          processor_fee_percentage_used: processorFeePercentageUsed,
          processor_fee_fixed_used: processorFeeFixedAmount,
          processor_fee_estimated: processorFeeEstimated,
          ...(autoConfirmFee && {
            processor_fee_confirmed: true,
            processor_fee_confirmed_amount: processorFeeEstimated,
          }),
          payment_fee_percentage: paymentFeePercentage,
          total_fee_amount: totalFeeAmount,
          total_fee_percentage: totalFeePercentage,
          total_fee_percentage_sum: totalFeePercentageSum,
          net_distributable_amount: netDistributableAmount,
          payment_method: transaction.cardTypeId ? String(transaction.cardTypeId) : undefined,
        },
      });

      await tx.tipDistribution.createMany({
        data: distributionLines.map((line) => ({
          tip_id: tip.id,
          recipient_type: line.recipient_type,
          employee_id: line.employee_id,
          amount: line.amount,
          percentage: line.percentage,
          payout_mode: payoutMode,
          // Only an employee's share can be owed, and only when the Store is
          // collecting it on their behalf — the Store never owes itself.
          settlement_status:
            payoutMode === DistributionPayoutMode.VIA_STORE &&
            line.recipient_type === DistributionRecipientType.EMPLOYEE
              ? SettlementStatus.OWED
              : SettlementStatus.NOT_REQUIRED,
        })),
      });
    });

    this.tipsService.triggerPerformanceChangeAlert(tip.store_id).catch(() => {});

    // Authoritative conversion: the payment is verified and applied exactly
    // once here (the COMPLETED check above makes a webhook/sweep race a no-op).
    // The event_id is deterministic so the browser pixel's Purchase for the
    // same tip (see app analytics.ts) deduplicates against this one in Meta.
    // The browser/request context saved when checkout started gives Meta the
    // IP, user agent, fbp/fbc it needs to match this to the ad click, and ties
    // GA4/PostHog back to the visitor's session.
    const trackingContext = parseTrackingContext(tip.tracking_context);
    this.analytics.track({
      name: AnalyticsEventNames.tipCompleted,
      eventId: `${AnalyticsEventNames.tipCompleted}_${tip.id}`,
      sourceUrl: trackingContext.source_url,
      user: {
        ...trackingContextToUserData(trackingContext),
        email: tip.customer_email ?? undefined,
        userId: tip.customer_user_id ?? undefined,
      },
      value: tip.amount / 100,
      currency: tip.currency,
      properties: { store_id: tip.store_id, tip_id: tip.id, transaction_id: tip.id },
    });
  }

  private async handleTransactionFailed(eventData?: Record<string, unknown>): Promise<void> {
    const transactionId = this.extractTransactionId(eventData);
    if (!transactionId) {
      this.logger.warn('Transaction-failed webhook missing TransactionId in EventData');
      return;
    }

    const transaction = await this.vivaTransactions.getTransaction(transactionId);
    const tipId = transaction.merchantTrns;
    if (!tipId) return;

    const tip = await this.prisma.tip.findUnique({
      where: { id: tipId },
      include: { payment_transaction: true },
    });
    if (!tip || !tip.payment_transaction) return;
    if (tip.status === TipStatus.COMPLETED || tip.status === TipStatus.FAILED) return;

    await this.prisma.$transaction([
      this.prisma.tip.update({ where: { id: tip.id }, data: { status: TipStatus.FAILED } }),
      this.prisma.paymentTransaction.update({
        where: { id: tip.payment_transaction.id },
        data: { status: 'FAILED', failure_reason: `Viva transaction status ${transaction.statusId ?? 'unknown'}` },
      }),
    ]);
  }

  // The one case Viva's docs say produces no webhook at all elsewhere — a
  // customer backing out via Smart Checkout's cancel/back button. No money
  // ever moved for this order, so unlike the payment/failure handlers above
  // there's nothing to re-verify against a transaction lookup; MerchantTrns
  // in the payload is trusted only as a lookup key, and the status write is
  // itself guarded to only ever downgrade a still-in-flight tip.
  private async handleOrderUpdated(eventData?: Record<string, unknown>): Promise<void> {
    if (eventData?.IsCancelled !== true) return;

    const merchantTrns = eventData?.MerchantTrns;
    const orderCode = eventData?.OrderCode;

    const tip =
      typeof merchantTrns === 'string'
        ? await this.prisma.tip.findUnique({
            where: { id: merchantTrns },
            include: { payment_transaction: true },
          })
        : orderCode !== undefined
          ? await this.prisma.tip.findFirst({
              where: { payment_transaction: { provider_order_code: String(orderCode) } },
              include: { payment_transaction: true },
            })
          : null;

    if (!tip || !tip.payment_transaction) {
      this.logger.warn(
        `Order-updated (cancelled) webhook could not be matched to a Tip (merchantTrns=${merchantTrns}, orderCode=${orderCode})`,
      );
      return;
    }

    // Never override a tip that already resolved some other way (completed,
    // failed, or a duplicate/out-of-order delivery of this same event).
    if (tip.status !== TipStatus.CREATED && tip.status !== TipStatus.PROCESSING) return;

    await this.prisma.$transaction([
      this.prisma.tip.update({ where: { id: tip.id }, data: { status: TipStatus.CANCELLED } }),
      this.prisma.paymentTransaction.update({
        where: { id: tip.payment_transaction.id },
        data: { status: 'CANCELLED' },
      }),
    ]);
  }

  private async handlePriceCalculated(eventData?: Record<string, unknown>): Promise<void> {
    // Failures below throw (rather than log and return) so they land in
    // webhook_events.processing_error where an admin can see them.
    const transactionId = this.extractTransactionId(eventData);
    if (!transactionId) {
      throw new Error('Price-calculated webhook missing TransactionId in EventData');
    }

    // Viva's real fee is `TotalCommission`, in major currency units (0.31 for
    // €0.31) — confirmed against a real production 1799 payload.
    const feeCandidate = eventData?.TotalCommission;
    if (typeof feeCandidate !== 'number') {
      throw new Error(`Could not extract TotalCommission from 1799 payload for transaction ${transactionId}`);
    }
    const confirmedFee = Math.round(feeCandidate * 100);

    let paymentTransaction = await this.prisma.paymentTransaction.findFirst({
      where: { provider_transaction_id: transactionId },
    });
    if (!paymentTransaction) {
      // No GUID on the payment yet — the 1799 can beat the 1796, and payments
      // applied by the reconciliation sweep never get one. Resolve the tip via
      // the transaction's merchantTrns instead of the order code: 16-digit
      // order codes can exceed Number.MAX_SAFE_INTEGER and lose precision once
      // the webhook JSON is parsed.
      const transaction = await this.vivaTransactions.getTransaction(transactionId);
      if (transaction?.merchantTrns) {
        paymentTransaction = await this.prisma.paymentTransaction.findFirst({
          where: { tip_id: transaction.merchantTrns },
        });
      }
      if (paymentTransaction && !paymentTransaction.provider_transaction_id) {
        await this.prisma.paymentTransaction.update({
          where: { id: paymentTransaction.id },
          data: {
            provider_transaction_id: transactionId,
            ...(!paymentTransaction.provider_authorization_id && {
              provider_authorization_id: transaction.authorizationId,
            }),
          },
        });
      }
    }
    if (!paymentTransaction) {
      throw new Error(`No PaymentTransaction found for provider_transaction_id=${transactionId}`);
    }

    await this.confirmProcessorFee(paymentTransaction, confirmedFee);
  }

  // Records the real processor fee and re-splits the distribution lines on it.
  // Shared by the 1799 webhook and the admin manual confirmation, so both
  // produce identical rows.
  async confirmProcessorFee(
    paymentTransaction: {
      id: string;
      tip_id: string;
      gross_amount: number;
      tip_amount: number;
      commission_amount: number;
      platform_fee_percentage: Prisma.Decimal | number | string;
    },
    confirmedFee: number,
  ): Promise<void> {
    const grossAmount = paymentTransaction.gross_amount;
    const tipAmount = paymentTransaction.tip_amount;
    const paymentFeePercentage = Math.round(((confirmedFee / grossAmount) * 100) * 100) / 100;
    const totalFeeAmount = paymentTransaction.commission_amount + confirmedFee;
    const totalFeePercentage = Math.round(((totalFeeAmount / grossAmount) * 100) * 100) / 100;
    // Tip base, same as applyVerifiedTransaction above.
    const totalFeePercentageSum =
      Math.round((Number(paymentTransaction.platform_fee_percentage) + (confirmedFee / tipAmount) * 100) * 100) / 100;
    // Based on tipAmount, not grossAmount — see the same fix/comment in
    // applyVerifiedTransaction above.
    const netDistributableAmount = Math.max(tipAmount - totalFeeAmount, 0);

    await this.prisma.$transaction(async (tx) => {
      await tx.paymentTransaction.update({
        where: { id: paymentTransaction.id },
        data: {
          processor_fee_confirmed_amount: confirmedFee,
          processor_fee_confirmed: true,
          payment_fee_percentage: paymentFeePercentage,
          total_fee_amount: totalFeeAmount,
          total_fee_percentage: totalFeePercentage,
          total_fee_percentage_sum: totalFeePercentageSum,
          net_distributable_amount: netDistributableAmount,
        },
      });

      await this.rescaleDistributions(tx, paymentTransaction.tip_id, netDistributableAmount);
    });
  }

  // The distribution lines were split from the *estimated* net when the payment
  // was applied. Once Viva's real fee is known, re-split the same lines on the
  // confirmed net using each line's frozen percentage. Only done while every
  // line is still untouched — once any share is claimed by a payout, a payout
  // request or a settlement, the split is no longer ours to change.
  private async rescaleDistributions(
    tx: Prisma.TransactionClient,
    tipId: string,
    netDistributableAmount: number,
  ): Promise<void> {
    const lines = await tx.tipDistribution.findMany({ where: { tip_id: tipId }, orderBy: { id: 'asc' } });
    if (lines.length === 0) return;

    const currentTotal = lines.reduce((sum, line) => sum + line.amount, 0);
    if (currentTotal === netDistributableAmount) return;

    const untouched = lines.every(
      (line) =>
        line.payout_status === PayoutStatus.PENDING &&
        !line.payout_id &&
        !line.payout_request_id &&
        !line.settlement_id,
    );
    if (!untouched) {
      this.logger.warn(
        `Not re-splitting tip ${tipId} on the confirmed fee: some distribution lines are already claimed`,
      );
      return;
    }

    // Same rule as the calculator: floor each share, remainder to one line — here
    // the one holding the largest share (the original first-listed line isn't
    // recorded on the row).
    const amounts = lines.map((line) => Math.floor((netDistributableAmount * Number(line.percentage)) / 100));
    const remainder = netDistributableAmount - amounts.reduce((sum, amount) => sum + amount, 0);
    const largest = lines.reduce((best, line, index) => (line.amount > lines[best].amount ? index : best), 0);
    amounts[largest] += remainder;

    for (const [index, line] of lines.entries()) {
      if (amounts[index] === line.amount) continue;
      await tx.tipDistribution.update({ where: { id: line.id }, data: { amount: amounts[index] } });
    }
  }

  // Admin backstop for payments whose 1799 never arrived (webhook off or
  // lost): the fee is read off the Viva dashboard and entered by hand. Only for
  // a succeeded payment that isn't confirmed yet.
  async confirmProcessorFeeManually(tipId: string, feeAmount: number): Promise<void> {
    const paymentTransaction = await this.prisma.paymentTransaction.findFirst({ where: { tip_id: tipId } });
    if (!paymentTransaction) throw new NotFoundException('Payment not found');
    if (paymentTransaction.status !== 'SUCCEEDED') {
      throw new BadRequestException('Only a succeeded payment can have its processor fee confirmed');
    }
    if (paymentTransaction.processor_fee_confirmed) {
      throw new BadRequestException('The processor fee is already confirmed');
    }
    await this.confirmProcessorFee(paymentTransaction, feeAmount);
  }

  private async handleReversalCreated(eventData?: Record<string, unknown>): Promise<void> {
    const merchantTrns = eventData?.MerchantTrns ?? eventData?.merchantTrns;
    if (typeof merchantTrns !== 'string') {
      this.logger.warn('Reversal-created webhook missing MerchantTrns to match a Refund');
      return;
    }

    const refund = await this.prisma.refund.findUnique({ where: { id: merchantTrns } });
    if (!refund) {
      this.logger.warn(`No local Refund found for reversal MerchantTrns=${merchantTrns}`);
      return;
    }

    await this.prisma.refund.update({
      where: { id: refund.id },
      data: { provider_status: 'CONFIRMED' },
    });
  }

  // Ids a bank-transfer webhook (768/769) carries that can match
  // Payout.provider_transfer_id. payouts.service stores the :send response's
  // `commandId` — the 769's `CommandId` — and only falls back to the fee
  // command's `bankCommandId` (the 769's `BankCommandId`) when Viva returned
  // no commandId. Every real 769 carries both, so CommandId must win.
  private bankTransferIds(eventData?: Record<string, unknown>): string[] {
    return [eventData?.CommandId, eventData?.BankCommandId].filter(
      (id): id is string => typeof id === 'string' && id.length > 0,
    );
  }

  // Viva sends a 769 whether or not the transfer went through — it carries no
  // success/failure field. A failure is signalled separately by a 2054
  // reversal (see handleAccountTransactionCreated), which can land after the
  // payout was already marked COMPLETED here and will then fail it.
  private async handleBankTransferExecuted(eventData?: Record<string, unknown>): Promise<void> {
    const ids = this.bankTransferIds(eventData);
    if (ids.length === 0) {
      throw new Error('Bank-transfer-executed webhook missing CommandId/BankCommandId to match a Payout');
    }

    const payout = await this.prisma.payout.findFirst({ where: { provider_transfer_id: { in: ids } } });
    if (!payout) {
      // Thrown, not logged, so an unmatched transfer is visible in
      // webhook_events.processing_error instead of silently "processed".
      throw new Error(`No Payout found for bank transfer CommandId/BankCommandId ${ids.join(', ')}`);
    }
    if (payout.status !== PayoutExecutionStatus.PROCESSING) return;

    await this.completePayout(payout.id);
  }

  private async completePayout(payoutId: string): Promise<void> {
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.payout.update({
        where: { id: payoutId },
        data: { status: PayoutExecutionStatus.COMPLETED, executed_at: now },
      });
      await tx.tipDistribution.updateMany({
        where: { payout_id: payoutId },
        data: { payout_status: PayoutStatus.PAID, paid_out_at: now },
      });
    });
  }

  // Viva does not always send a 769 for a non-instant transfer; the only
  // signal is the wallet debit itself — a 2054 with the same SubTypeId as a
  // reversal, but a negative amount and no ParentId ("Money out to IBAN …").
  // It carries none of our ids, so the payout is matched by amount among
  // PROCESSING ones; an ambiguous or missing match throws so it stays visible
  // in webhook_events.processing_error rather than completing the wrong payout.
  private async handleBankTransferDebit(eventData: Record<string, unknown>): Promise<void> {
    if (eventData.StatusId !== VIVA_TRANSACTION_STATUS_SUCCESS) return;
    const amount = Math.round(Math.abs(eventData.Amount as number) * 100);

    const candidates = await this.prisma.payout.findMany({
      where: { status: PayoutExecutionStatus.PROCESSING, provider_transfer_id: { not: null }, amount },
      take: 2,
    });
    if (candidates.length !== 1) {
      throw new Error(
        `Bank-transfer debit (2054/30) of ${amount}: expected exactly one PROCESSING payout, found ${candidates.length}`,
      );
    }
    await this.completePayout(candidates[0].id);
  }

  // Only the outgoing-bank-transfer reversal (SubTypeId 30) matters here;
  // every other wallet movement (top-ups, fees, billing) is ignored. Its
  // ParentId is the WalletTransactionId of the 769 for the failed transfer,
  // which is only in that stored 769's payload — so the payout is reached
  // through it.
  private async handleAccountTransactionCreated(eventData?: Record<string, unknown>): Promise<void> {
    if (eventData?.SubTypeId === VIVA_ACCOUNT_TRANSACTION_SUBTYPE_TRANSFER_REVERSAL) {
      // A reversal credits the wallet back; a debit is the transfer leaving.
      return typeof eventData.Amount === 'number' && eventData.Amount < 0
        ? this.handleBankTransferDebit(eventData)
        : this.handleBankTransferReversal(eventData);
    }
    if (isVivaFeeDebit(eventData)) {
      return this.recordProviderFee(eventData!);
    }
  }

  // One ProviderFee row per Viva fee debit — the ledger behind Viva's
  // monthly invoices. Upserted on the wallet transaction id, so redelivery
  // and the reconciliation retry are both harmless.
  private async recordProviderFee(eventData: Record<string, unknown>): Promise<void> {
    const walletTransactionId = eventData.WalletTransactionId;
    if (typeof walletTransactionId !== 'string') {
      throw new Error('Fee debit (2054) missing WalletTransactionId');
    }
    const description = typeof eventData.Description === 'string' ? eventData.Description : '';
    const period = parseVivaBillingPeriod(description);

    await this.prisma.providerFee.upsert({
      where: { provider_transaction_id: walletTransactionId },
      update: {},
      create: {
        provider_transaction_id: walletTransactionId,
        parent_transaction_id: typeof eventData.ParentId === 'string' ? eventData.ParentId : null,
        category: vivaFeeCategory(eventData.SubTypeId as number),
        amount: Math.round(Math.abs(eventData.Amount as number) * 100),
        currency: currencyFromIsoNumeric(eventData.CurrencyCode),
        description,
        tag: typeof eventData.Tag === 'string' ? eventData.Tag : null,
        sub_type_id: eventData.SubTypeId as number,
        period_from: period?.from ?? null,
        period_to: period?.to ?? null,
        charged_at: new Date(),
      },
    });
  }

  // Fills in a payout's transfer fee when the :send response didn't carry
  // one. Viva's `Fee` here is in major units.
  private async handleBankTransferCreated(eventData?: Record<string, unknown>): Promise<void> {
    const fee = eventData?.Fee;
    const ids = this.bankTransferIds(eventData);
    if (typeof fee !== 'number' || ids.length === 0) return;

    await this.prisma.payout.updateMany({
      where: { provider_transfer_id: { in: ids }, provider_fee: null },
      data: { provider_fee: Math.round(fee * 100) },
    });
  }

  private async handleBankTransferReversal(eventData: Record<string, unknown>): Promise<void> {

    const parentId = eventData?.ParentId;
    if (typeof parentId !== 'string') {
      throw new Error('Bank-transfer reversal (2054/30) missing ParentId');
    }

    const executedEvent = await this.prisma.webhookEvent.findFirst({
      where: {
        event_type_id: VivaWebhookEventTypeId.COMMAND_BANK_TRANSFER_EXECUTED,
        payload: { path: ['EventData', 'WalletTransactionId'], equals: parentId },
      },
    });
    if (!executedEvent) {
      throw new Error(`Bank-transfer reversal: no 769 webhook with WalletTransactionId=${parentId}`);
    }

    const executedData = (executedEvent.payload as { EventData?: Record<string, unknown> } | null)?.EventData;
    const ids = this.bankTransferIds(executedData);
    const payout = ids.length
      ? await this.prisma.payout.findFirst({ where: { provider_transfer_id: { in: ids } } })
      : null;
    if (!payout) {
      throw new Error(`Bank-transfer reversal: no Payout found for CommandId/BankCommandId ${ids.join(', ')}`);
    }

    await this.failPayout(payout.id, 'Viva reversed the bank transfer (it did not reach the bank account)');
  }

  // Marks a payout FAILED and releases its shares so the next payout run (or
  // the payout request's re-approval) can pick them up again. Valid from
  // PROCESSING and from COMPLETED: a reversal can arrive after the 769
  // already completed the payout.
  private async failPayout(payoutId: string, reason: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.payout.updateMany({
        where: {
          id: payoutId,
          status: { in: [PayoutExecutionStatus.PROCESSING, PayoutExecutionStatus.COMPLETED] },
        },
        data: { status: PayoutExecutionStatus.FAILED, failure_reason: reason, executed_at: null },
      });
      if (count === 0) return; // already FAILED/CANCELLED — duplicate reversal

      await tx.tipDistribution.updateMany({
        where: { payout_id: payoutId },
        data: { payout_status: PayoutStatus.PENDING, payout_id: null, paid_out_at: null },
      });
      // If this payout was executed by approving an invoice-backed
      // PayoutRequest, put the request back in the admin queue. Its
      // distributions are still locked to it (payout_request_id untouched
      // above), so the admin can simply approve again.
      await tx.payoutRequest.updateMany({
        where: { payout_id: payoutId, status: PayoutRequestStatus.APPROVED },
        data: {
          status: PayoutRequestStatus.PENDING_REVIEW,
          payout_id: null,
          failure_reason: reason,
        },
      });
    });
  }

  // The exact EventData field name is unverified (see VivaWebhookEventTypeId
  // comment) — try the plausible candidates. Never trust the payload's
  // claimed status directly: PayoutAccountsService.promoteIfVerified always
  // re-fetches the connected account from Viva before promoting, same "go
  // check, don't trust" pattern as every other handler in this file.
  private async handleConnectedAccountStatusChanged(eventData?: Record<string, unknown>): Promise<void> {
    const accountId = this.extractConnectedAccountId(eventData);
    if (!accountId) {
      this.logger.warn('Account-status webhook missing a connected account id in EventData');
      return;
    }

    const account = await this.prisma.payoutAccount.findFirst({ where: { connected_account_id: accountId } });
    if (!account) {
      this.logger.warn(`No PayoutAccount found for connected_account_id=${accountId}`);
      return;
    }

    await this.payoutAccountsService.promoteIfVerified(account);
  }

  private extractConnectedAccountId(eventData?: Record<string, unknown>): string | undefined {
    if (!eventData) return undefined;
    const candidate = eventData.AccountId ?? eventData.accountId ?? eventData.Id ?? eventData.id;
    return typeof candidate === 'string' ? candidate : undefined;
  }

  private async handleConnectedAccountTransferCreated(eventData?: Record<string, unknown>): Promise<void> {
    const transferId = eventData?.TransferId ?? eventData?.transferId ?? eventData?.Id;
    if (typeof transferId !== 'string') {
      this.logger.warn('Transfer-created webhook missing a transfer id to match a Payout');
      return;
    }

    const payout = await this.prisma.payout.findFirst({ where: { provider_transfer_id: transferId } });
    if (!payout) {
      this.logger.warn(`No Payout found for provider_transfer_id=${transferId}`);
      return;
    }
    if (payout.status !== PayoutExecutionStatus.PROCESSING) return;

    await this.prisma.$transaction(async (tx) => {
      await tx.payout.update({
        where: { id: payout.id },
        data: { status: PayoutExecutionStatus.COMPLETED, executed_at: new Date() },
      });
      await tx.tipDistribution.updateMany({
        where: { payout_id: payout.id },
        data: { payout_status: PayoutStatus.PAID, paid_out_at: new Date() },
      });
    });
  }
}
