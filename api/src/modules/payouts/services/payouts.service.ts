import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AccessControlService, AuthUser } from '@/shared/services/access-control/access-control.service';
import { PlatformFinanceConfig } from '@/shared/config/platform-finance/platform-finance.config';
import { VivaConfig } from '@/integrations/viva/viva.config';
import { VivaBankTransfersService } from '@/integrations/viva/services/viva-bank-transfers.service';
import { PayoutAccountsService } from '@/modules/payout-accounts/payout-accounts.service';
import { paginate } from '@/shared/utils/pagination/pagination-query.schema';
import { resolveTranslatedText, TranslatedText } from '@/shared/utils/translation/translation.utils';
import {
  CONNECTED_ACCOUNTS_PROVIDER,
  ConnectedAccountsProvider,
} from '@/shared/services/connected-accounts/connected-accounts-provider.interface';
import { RunPayoutDto } from '../dto/run-payout.dto';
import { PayoutsQueryType } from '../dto/payouts-query.schema';
import { DistributionsQueryType } from '../dto/distributions-query.schema';
import { AdminPayoutsQueryType } from '../dto/admin-payouts-query.schema';
import { buildPayoutTransferDescription } from '../utils/payout-transfer-description.utils';
import {
  eligibleDistributionsWhere,
  groupDistributions,
  RecipientGroup,
  STORE_GROUP_KEY,
} from '../utils/payout-groups.utils';
import {
  DistributionRecipientType,
  Language,
  OrganizationRole,
  PayoutAccountStatus,
  PayoutExecutionStatus,
  PayoutMethod,
  PayoutStatus,
  TipStatus,
} from 'generated/prisma';

export type { RecipientGroup } from '../utils/payout-groups.utils';

export type PayoutSkipReason =
  | 'NO_PAYOUT_ACCOUNT'
  | 'ACCOUNT_NOT_ACTIVE'
  | 'NO_LINKED_USER'
  | 'TRANSFER_FAILED'
  // AppConfig.payout_invoice_required is on: the Store's own money only
  // moves through an invoice-backed PayoutRequest, never a self-service run.
  | 'INVOICE_REQUIRED';

export interface SkippedRecipient {
  recipient_type: DistributionRecipientType;
  employee_id?: string;
  store_id?: string;
  reason: PayoutSkipReason;
}

export interface ResolvedPayoutAccount {
  payoutAccount: {
    id: string;
    payout_method: PayoutMethod;
    bank_account_id: string | null;
    connected_account_id: string | null;
  } | null;
  reason?: SkippedRecipient['reason'];
}

export type ManualPayoutTipSkipReason =
  | 'TIP_NOT_FOUND'
  | 'TIP_NOT_COMPLETED'
  | 'FEE_NOT_CONFIRMED'
  | 'ALREADY_CLAIMED'
  | 'PAYOUT_REQUESTED';

export type DistributionHoldReason = 'HOLD_WINDOW' | 'FEE_NOT_CONFIRMED' | 'PAYOUT_REQUESTED';

@Injectable()
export class PayoutsService {
  private readonly logger = new Logger(PayoutsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly accessControl: AccessControlService,
    private readonly platformFinanceConfig: PlatformFinanceConfig,
    private readonly vivaConfig: VivaConfig,
    private readonly vivaBankTransfers: VivaBankTransfersService,
    private readonly payoutAccountsService: PayoutAccountsService,
    @Inject(CONNECTED_ACCOUNTS_PROVIDER) private readonly connectedAccountsProvider: ConnectedAccountsProvider,
  ) {}

  // Read-only breakdown of what a "Pay out now" run would actually do —
  // same grouping/account-resolution logic as run(), without claiming or
  // transferring anything, so the confirmation UI can show real per-recipient
  // amounts and who'll be skipped (and why) before the owner commits.
  async previewEligiblePayouts(user: AuthUser, storeId: string) {
    await this.accessControl.assertStoreAccess(user, storeId, [OrganizationRole.OWNER]);

    const [groups, store, invoiceRequired] = await Promise.all([
      this.loadEligibleGroups(storeId),
      this.prisma.store.findUnique({ where: { id: storeId }, select: { name: true, primary_language: true } }),
      this.platformFinanceConfig.isPayoutInvoiceRequired(),
    ]);

    const recipients = await Promise.all(
      groups.map(async (group) => {
        const gated = invoiceRequired && group.key === STORE_GROUP_KEY;
        const account: ResolvedPayoutAccount = gated
          ? { payoutAccount: null, reason: 'INVOICE_REQUIRED' }
          : await this.resolvePayoutAccount(group);
        const name =
          group.recipientType === DistributionRecipientType.STORE
            ? (store?.name ?? 'Store')
            : await this.resolveEmployeeName(group.employeeId!, store?.primary_language ?? Language.EN);

        return {
          recipient_type: group.recipientType,
          employee_id: group.employeeId,
          name,
          amount: group.amount,
          own_share_amount: group.ownShare,
          held_for_staff_amount: group.heldForStaff,
          currency: group.currency,
          will_be_paid: !!account.payoutAccount,
          skip_reason: account.reason,
        };
      }),
    );

    const payable = recipients.filter((r) => r.will_be_paid);
    const total_amount = payable.reduce((sum, r) => sum + r.amount, 0);
    const total_held_for_staff_amount = payable.reduce((sum, r) => sum + r.held_for_staff_amount, 0);

    return { total_amount, total_held_for_staff_amount, recipients };
  }

  private async resolveEmployeeName(employeeId: string, primaryLanguage: Language): Promise<string> {
    const employee = await this.prisma.employee.findUnique({ where: { id: employeeId } });
    return (employee && resolveTranslatedText(employee.full_name as TranslatedText, undefined, primaryLanguage)) || 'Employee';
  }

  async run(user: AuthUser, storeId: string, dto: RunPayoutDto) {
    await this.accessControl.assertStoreAccess(user, storeId, [OrganizationRole.OWNER]);

    const walletId = this.vivaConfig.getWalletId();
    if (!walletId) {
      throw new BadRequestException('VIVA_WALLET_ID is not configured — payouts cannot be executed yet');
    }

    const [groups, invoiceRequired] = await Promise.all([
      this.loadEligibleGroups(storeId, dto.employee_id),
      this.platformFinanceConfig.isPayoutInvoiceRequired(),
    ]);
    const payouts: any[] = [];
    const skipped: SkippedRecipient[] = [];

    for (const group of groups) {
      // Never a hard failure: DIRECT employee shares aren't the Store's
      // money and no invoice covers them, so staff must not be blocked by
      // the Store's paperwork. The Store row is simply reported as skipped.
      if (invoiceRequired && group.key === STORE_GROUP_KEY) {
        skipped.push({ recipient_type: group.recipientType, reason: 'INVOICE_REQUIRED' });
        continue;
      }

      const account = await this.resolvePayoutAccount(group);
      if (!account.payoutAccount) {
        skipped.push({ recipient_type: group.recipientType, employee_id: group.employeeId, reason: account.reason! });
        continue;
      }

      const claimed = await this.claimGroup(group, account.payoutAccount.id, walletId);
      if (!claimed) continue;

      const executed = await this.executeTransfer(claimed, account.payoutAccount, walletId);
      payouts.push(executed);
      if (executed.status === PayoutExecutionStatus.FAILED) {
        skipped.push({ recipient_type: group.recipientType, employee_id: group.employeeId, reason: 'TRANSFER_FAILED' });
      }
    }

    return { payouts, skipped_recipients: skipped };
  }

  // Admin-triggered payout of specific tips, skipping only the hold window —
  // meant for testing the real transfer path without waiting it out. Every
  // other gate stays: the tip must be settled, Viva's real fee confirmed, and
  // the share unclaimed and not locked into a payout request. Goes through the
  // same grouping, account resolution, claim and transfer steps as run().
  async runManualForTips(tipIds: string[]) {
    const walletId = this.vivaConfig.getWalletId();
    if (!walletId) {
      throw new BadRequestException('VIVA_WALLET_ID is not configured — payouts cannot be executed yet');
    }

    const uniqueTipIds = Array.from(new Set(tipIds));
    const [distributions, foundTips, invoiceRequired] = await Promise.all([
      this.prisma.tipDistribution.findMany({
        where: { tip_id: { in: uniqueTipIds } },
        include: { tip: { include: { payment_transaction: true } } },
      }),
      this.prisma.tip.findMany({ where: { id: { in: uniqueTipIds } }, select: { id: true } }),
      this.platformFinanceConfig.isPayoutInvoiceRequired(),
    ]);

    const skippedTips: { tip_id: string; reason: ManualPayoutTipSkipReason }[] = [];
    const foundIds = new Set(foundTips.map((tip) => tip.id));
    for (const tipId of uniqueTipIds) {
      if (!foundIds.has(tipId)) skippedTips.push({ tip_id: tipId, reason: 'TIP_NOT_FOUND' });
    }

    const eligible = new Map<string, typeof distributions>();
    const skippedReasons = new Map<string, ManualPayoutTipSkipReason>();
    for (const distribution of distributions) {
      const reason = this.manualSkipReason(distribution);
      if (reason) {
        skippedReasons.set(distribution.tip_id, reason);
        continue;
      }
      const storeId = distribution.tip.store_id;
      eligible.set(storeId, [...(eligible.get(storeId) ?? []), distribution]);
    }
    // A tip with any payable line is not reported as skipped.
    const payableTipIds = new Set(Array.from(eligible.values()).flat().map((d) => d.tip_id));
    for (const [tipId, reason] of skippedReasons) {
      if (!payableTipIds.has(tipId)) skippedTips.push({ tip_id: tipId, reason });
    }

    const payouts: any[] = [];
    const skipped: SkippedRecipient[] = [];

    for (const [storeId, storeDistributions] of eligible) {
      for (const group of groupDistributions(storeId, storeDistributions)) {
        if (invoiceRequired && group.key === STORE_GROUP_KEY) {
          skipped.push({ recipient_type: group.recipientType, store_id: storeId, reason: 'INVOICE_REQUIRED' });
          continue;
        }

        const account = await this.resolvePayoutAccount(group);
        if (!account.payoutAccount) {
          skipped.push({
            recipient_type: group.recipientType,
            employee_id: group.employeeId,
            store_id: storeId,
            reason: account.reason!,
          });
          continue;
        }

        const claimed = await this.claimGroup(group, account.payoutAccount.id, walletId);
        if (!claimed) continue;

        const executed = await this.executeTransfer(claimed, account.payoutAccount, walletId);
        payouts.push(executed);
        if (executed.status === PayoutExecutionStatus.FAILED) {
          skipped.push({
            recipient_type: group.recipientType,
            employee_id: group.employeeId,
            store_id: storeId,
            reason: 'TRANSFER_FAILED',
          });
        }
      }
    }

    return { payouts, skipped_recipients: skipped, skipped_tips: skippedTips };
  }

  private manualSkipReason(distribution: {
    payout_id: string | null;
    payout_request_id: string | null;
    payout_status: PayoutStatus;
    tip: { status: TipStatus; payment_transaction: { processor_fee_confirmed: boolean } | null };
  }): ManualPayoutTipSkipReason | null {
    if (distribution.tip.status !== TipStatus.COMPLETED) return 'TIP_NOT_COMPLETED';
    if (distribution.payout_id || distribution.payout_status !== PayoutStatus.PENDING) return 'ALREADY_CLAIMED';
    if (distribution.payout_request_id) return 'PAYOUT_REQUESTED';
    if (!distribution.tip.payment_transaction?.processor_fee_confirmed) return 'FEE_NOT_CONFIRMED';
    return null;
  }

  private async loadEligibleGroups(storeId: string, employeeIdFilter?: string): Promise<RecipientGroup[]> {
    const holdWindowHours = await this.platformFinanceConfig.getPayoutHoldWindowHours();
    const holdCutoff = this.holdCutoff(holdWindowHours);

    const distributions = await this.prisma.tipDistribution.findMany({
      where: eligibleDistributionsWhere(storeId, holdCutoff, employeeIdFilter),
      include: { tip: true },
    });

    return groupDistributions(storeId, distributions);
  }

  // Public so PayoutRequestsService can reuse the exact same account
  // resolution, claim and transfer steps when an admin approves a request.
  async resolvePayoutAccount(group: Pick<RecipientGroup, 'recipientType' | 'storeId' | 'employeeId'>): Promise<ResolvedPayoutAccount> {
    let payoutAccount;

    if (group.recipientType === DistributionRecipientType.STORE) {
      payoutAccount = await this.prisma.payoutAccount.findUnique({ where: { store_id: group.storeId } });
    } else {
      const employee = await this.prisma.employee.findUnique({ where: { id: group.employeeId } });
      if (!employee?.user_id) {
        return { payoutAccount: null, reason: 'NO_LINKED_USER' };
      }
      payoutAccount = await this.prisma.payoutAccount.findUnique({ where: { user_id: employee.user_id } });
    }

    if (!payoutAccount) {
      return { payoutAccount: null, reason: 'NO_PAYOUT_ACCOUNT' };
    }

    // Opportunistic promotion, in case a payout run is the first thing to
    // touch this account since it was linked — the same check is also
    // available on demand via PayoutAccountsService.refreshStatusForStore/
    // ForUser, so a freshly-linked account isn't stuck waiting for this.
    payoutAccount = await this.payoutAccountsService.promoteIfVerified(payoutAccount);

    const usable =
      payoutAccount.payout_method === PayoutMethod.CONNECTED_ACCOUNT
        ? !!payoutAccount.connected_account_id
        : !!payoutAccount.bank_account_id;

    if (payoutAccount.status !== PayoutAccountStatus.ACTIVE || !usable) {
      return { payoutAccount: null, reason: 'ACCOUNT_NOT_ACTIVE' };
    }

    return {
      payoutAccount: {
        id: payoutAccount.id,
        payout_method: payoutAccount.payout_method,
        bank_account_id: payoutAccount.bank_account_id,
        connected_account_id: payoutAccount.connected_account_id,
      },
    };
  }

  // Atomically creates the Payout and stamps it onto the distributions. The
  // where-clause is the double-spend guard: a row already claimed by another
  // concurrent run (payout_id set) or locked into a different payout request
  // is left alone. `payoutRequestId` scopes the claim to rows locked by that
  // request; without it only unlocked rows are claimable.
  async claimGroup(group: RecipientGroup, payoutAccountId: string, _walletId: number, payoutRequestId: string | null = null) {
    return this.prisma.$transaction(async (tx) => {
      const payout = await tx.payout.create({
        data: {
          recipient_type: group.recipientType,
          store_id: group.storeId,
          employee_id: group.employeeId,
          payout_account_id: payoutAccountId,
          amount: group.amount,
          currency: group.currency as any,
          status: PayoutExecutionStatus.PROCESSING,
        },
      });

      const claim = await tx.tipDistribution.updateMany({
        where: {
          id: { in: group.distributionIds },
          payout_id: null,
          payout_request_id: payoutRequestId,
          payout_status: PayoutStatus.PENDING,
        },
        data: { payout_id: payout.id, payout_status: PayoutStatus.PROCESSING },
      });

      if (claim.count === 0) {
        await tx.payout.delete({ where: { id: payout.id } });
        return null;
      }

      if (claim.count < group.distributionIds.length) {
        const actual = await tx.tipDistribution.aggregate({
          where: { payout_id: payout.id },
          _sum: { amount: true },
        });
        await tx.payout.update({ where: { id: payout.id }, data: { amount: actual._sum.amount ?? 0 } });
      }

      return tx.payout.findUniqueOrThrow({ where: { id: payout.id } });
    });
  }

  // On failure the Payout is marked FAILED and its distributions go back to
  // PENDING / payout_id null — but payout_request_id is deliberately left
  // untouched, so rows locked into a request stay locked for a retry.
  async executeTransfer(
    payout: any,
    account: { payout_method: PayoutMethod; bank_account_id: string | null; connected_account_id: string | null },
    walletId: number,
  ) {
    try {
      const { transferId, fee } =
        account.payout_method === PayoutMethod.CONNECTED_ACCOUNT
          ? { transferId: await this.executeConnectedAccountTransfer(payout, account.connected_account_id!), fee: null }
          : await this.executeBankTransfer(payout, account.bank_account_id!, walletId);

      return this.prisma.payout.update({
        where: { id: payout.id },
        data: { provider_transfer_id: transferId, provider_fee: fee },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Transfer failed for payout ${payout.id}: ${message}`);

      return this.prisma.$transaction(async (tx) => {
        const failed = await tx.payout.update({
          where: { id: payout.id },
          data: { status: PayoutExecutionStatus.FAILED, failure_reason: message },
        });
        await tx.tipDistribution.updateMany({
          where: { payout_id: payout.id },
          data: { payout_id: null, payout_status: PayoutStatus.PENDING },
        });
        return failed;
      });
    }
  }

  // `fee` is what Viva charges the platform wallet for the transfer, on top
  // of the amount — the :send response's, else the fee quote's (both major
  // units), converted to minor units. Null when Viva reported neither; the
  // 768 webhook fills it in later in that case.
  private async executeBankTransfer(
    payout: any,
    bankAccountId: string,
    walletId: number,
  ): Promise<{ transferId: string; fee: number | null }> {
    const instructionTypesResponse = await this.vivaBankTransfers.getInstructionTypes(bankAccountId, payout.amount);
    const instructionTypes = instructionTypesResponse.instructionTypes ?? [];
    if (instructionTypes.length === 0) {
      throw new Error('No supported bank transfer instruction types for this account');
    }
    // 1 (Shared) is Viva's own default when unspecified — prefer it when
    // supported, otherwise fall back to whatever this account does support.
    const instructionType = instructionTypes.includes(1) ? 1 : instructionTypes[0];

    const fee = await this.vivaBankTransfers.createBankTransferFee(bankAccountId, {
      amount: payout.amount,
      walletId,
      instructionType,
    });

    const execution = await this.vivaBankTransfers.executeBankTransfer(bankAccountId, {
      amount: payout.amount,
      walletId,
      bankCommandId: fee.bankCommandId,
      description: await this.transferDescription(payout),
    });

    const feeMajor = execution.fee ?? fee.fee;
    return {
      transferId: (execution.commandId ?? fee.bankCommandId)!,
      fee: typeof feeMajor === 'number' ? Math.round(feeMajor * 100) : null,
    };
  }

  // No fee-quote step here (unlike executeBankTransfer) — Marketplace
  // transfers don't have Viva's Bank Transfer fee-quote concept. `transactionId`
  // is deliberately omitted: a Payout here bundles distributions across
  // possibly many settled Tips (accumulated since the hold window), not one
  // specific customer payment, so there's no single transaction to anchor
  // to — Viva's own docs say an empty/already-settled transactionId makes
  // this an instant balance transfer, which is exactly the batched-payout
  // model this method is called from.
  private async executeConnectedAccountTransfer(payout: any, connectedAccountId: string): Promise<string> {
    const transfer = await this.connectedAccountsProvider.createTransfer({
      connectedAccountId,
      amount: payout.amount,
      description: await this.transferDescription(payout),
    });

    return transfer.transferId;
  }

  // Shown on the Viva transfer and the receiving bank statement, so a line
  // there can be traced back to our payout and store. An employee payout is
  // labelled with the employee's store. A failed lookup never blocks the
  // transfer — it just falls back to the payout id alone.
  private async transferDescription(payout: {
    id: string;
    store_id?: string | null;
    employee_id?: string | null;
  }): Promise<string> {
    try {
      const storeId =
        payout.store_id ??
        (payout.employee_id
          ? (await this.prisma.employee.findUnique({ where: { id: payout.employee_id }, select: { store_id: true } }))
              ?.store_id
          : null) ??
        null;
      const store = storeId
        ? await this.prisma.store.findUnique({ where: { id: storeId }, select: { name: true } })
        : null;
      return buildPayoutTransferDescription({ payoutId: payout.id, storeId, storeName: store?.name ?? null });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Could not resolve the store for payout ${payout.id}'s transfer description: ${message}`);
      return buildPayoutTransferDescription({ payoutId: payout.id, storeId: null, storeName: null });
    }
  }

  async findForStore(user: AuthUser, storeId: string, query: PayoutsQueryType) {
    await this.accessControl.assertStoreAccess(user, storeId, [OrganizationRole.OWNER, OrganizationRole.ACCOUNTANT]);

    const where = { OR: [{ store_id: storeId }, { employee: { store_id: storeId } }] };
    const [items, total] = await Promise.all([
      this.prisma.payout.findMany({
        where,
        include: {
          employee: {
            include: { store: { select: { primary_language: true } } },
          },
          payout_account: true,
        },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        orderBy: { created_at: 'desc' },
      }),
      this.prisma.payout.count({ where }),
    ]);

    return paginate(await this.attachBreakdowns(items.map((item) => this.resolvePayoutRefs(item))), total, query);
  }

  async findForEmployee(user: AuthUser, employeeId: string, query: PayoutsQueryType) {
    await this.accessControl.assertEmployeeSelfOrStoreAccess(user, employeeId);

    const where = { employee_id: employeeId };
    const [items, total] = await Promise.all([
      this.prisma.payout.findMany({
        where,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        orderBy: { created_at: 'desc' },
      }),
      this.prisma.payout.count({ where }),
    ]);

    return paginate(items, total, query);
  }

  // A payout's own-share/held-for-staff split, derived from the distributions
  // it covers rather than stored on the row: a STORE payout's EMPLOYEE-type
  // distributions are exactly the shares pooled under a VIA_STORE rule.
  private async attachBreakdowns<T extends { id: string; recipient_type: DistributionRecipientType }>(
    payouts: T[],
  ): Promise<(T & { own_share_amount: number; held_for_staff_amount: number })[]> {
    if (payouts.length === 0) return [];

    const sums = await this.prisma.tipDistribution.groupBy({
      by: ['payout_id', 'recipient_type'],
      where: { payout_id: { in: payouts.map((payout) => payout.id) } },
      _sum: { amount: true },
    });

    return payouts.map((payout) => {
      const rows = sums.filter((row) => row.payout_id === payout.id);
      const sumOf = (type: DistributionRecipientType) =>
        rows.filter((row) => row.recipient_type === type).reduce((total, row) => total + (row._sum.amount ?? 0), 0);

      return {
        ...payout,
        own_share_amount: sumOf(payout.recipient_type),
        held_for_staff_amount:
          payout.recipient_type === DistributionRecipientType.STORE
            ? sumOf(DistributionRecipientType.EMPLOYEE)
            : 0,
      };
    });
  }

  private readonly payoutRefsInclude = {
    store: { select: { id: true, name: true, slug: true } },
    employee: {
      include: { store: { select: { id: true, name: true, slug: true, primary_language: true } } },
    },
    payout_account: true,
  } as const;

  // A payout's store comes directly off store_id for STORE recipients, or
  // via the recipient Employee's own store for EMPLOYEE recipients — this
  // normalizes both into a single `store` ref and resolves the employee's
  // translated display name (raw Json otherwise).
  private resolvePayoutRefs<T extends { store?: any; employee: any }>(payout: T) {
    const store = payout.store ?? payout.employee?.store ?? null;
    return {
      ...payout,
      store: store ? { id: store.id, name: store.name, slug: store.slug } : null,
      employee: payout.employee
        ? {
            id: payout.employee.id,
            full_name:
              resolveTranslatedText(payout.employee.full_name, undefined, payout.employee.store?.primary_language ?? Language.EN) ?? '',
          }
        : null,
    };
  }

  async findAllAdmin(query: AdminPayoutsQueryType) {
    const where: any = {};
    const and: any[] = [];
    if (query.store_id) and.push({ OR: [{ store_id: query.store_id }, { employee: { store_id: query.store_id } }] });
    if (query.recipient_type) where.recipient_type = query.recipient_type;
    if (query.status) where.status = query.status;
    if (query.date_from || query.date_to) {
      where.created_at = {};
      if (query.date_from) where.created_at.gte = new Date(query.date_from);
      if (query.date_to) where.created_at.lte = new Date(query.date_to);
    }
    if (query.search) {
      and.push({
        OR: [
          { id: { contains: query.search, mode: 'insensitive' } },
          { store: { name: { contains: query.search, mode: 'insensitive' } } },
          { employee: { full_name: { contains: query.search, mode: 'insensitive' } } },
        ],
      });
    }
    if (and.length) where.AND = and;

    const [items, total] = await Promise.all([
      this.prisma.payout.findMany({
        where,
        include: this.payoutRefsInclude,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        orderBy: { created_at: 'desc' },
      }),
      this.prisma.payout.count({ where }),
    ]);

    return paginate(await this.attachBreakdowns(items.map((item) => this.resolvePayoutRefs(item))), total, query);
  }

  async findOneAdmin(id: string) {
    const payout = await this.prisma.payout.findUnique({
      where: { id },
      include: {
        ...this.payoutRefsInclude,
        distributions: { include: { tip: true } },
      },
    });
    if (!payout) throw new NotFoundException('Payout not found');
    return (await this.attachBreakdowns([this.resolvePayoutRefs(payout)]))[0];
  }

  async findDistributionsForStore(user: AuthUser, storeId: string, query: DistributionsQueryType) {
    await this.accessControl.assertStoreAccess(user, storeId, [
      OrganizationRole.OWNER,
      OrganizationRole.STORE_MANAGER,
      OrganizationRole.ACCOUNTANT,
    ]);

    const where: any = {
      tip: { store_id: storeId },
      ...(query.payout_status ? { payout_status: query.payout_status } : {}),
      ...(query.recipient_type ? { recipient_type: query.recipient_type } : {}),
      ...(query.employee_id ? { employee_id: query.employee_id } : {}),
    };
    if (query.date_from || query.date_to) {
      where.created_at = {};
      if (query.date_from) where.created_at.gte = new Date(query.date_from);
      if (query.date_to) where.created_at.lte = new Date(query.date_to);
    }

    const [items, total, store] = await Promise.all([
      this.prisma.tipDistribution.findMany({
        where,
        include: { tip: { include: { payment_transaction: true } }, employee: true },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        orderBy: { created_at: 'desc' },
      }),
      this.prisma.tipDistribution.count({ where }),
      this.prisma.store.findUnique({ where: { id: storeId }, select: { primary_language: true } }),
    ]);

    const holdWindowHours = await this.platformFinanceConfig.getPayoutHoldWindowHours();
    const holdCutoff = this.holdCutoff(holdWindowHours);
    const primaryLanguage = store?.primary_language ?? Language.EN;
    const data = items.map((distribution) => ({
      ...distribution,
      employee: distribution.employee
        ? {
            id: distribution.employee.id,
            full_name:
              resolveTranslatedText(
                distribution.employee.full_name as TranslatedText,
                undefined,
                primaryLanguage,
              ) ?? '',
          }
        : null,
      ...this.resolveEligibility(distribution, holdCutoff, holdWindowHours),
    }));

    const summary = await this.summarizePendingDistributions(storeId, holdCutoff, holdWindowHours);

    return { ...paginate(data, total, query), summary };
  }

  private holdCutoff(holdWindowHours: number): Date {
    return new Date(Date.now() - holdWindowHours * 60 * 60 * 1000);
  }

  // Distinguishes *why* a distribution isn't payable yet, and gives an ETA
  // when one is knowable — the hold window is a fixed, predictable clock
  // (paid_at + holdWindowHours), but fee confirmation depends entirely on
  // Viva sending the 1799 webhook, which has no schedule we can promise.
  private resolveEligibility(
    distribution: {
      payout_status: PayoutStatus;
      payout_request_id?: string | null;
      tip: { status: TipStatus; paid_at: Date | null; payment_transaction: { processor_fee_confirmed: boolean } | null };
    },
    holdCutoff: Date,
    holdWindowHours: number,
  ): { eligible_now: boolean; hold_reason: DistributionHoldReason | null; eligible_at: Date | null } {
    if (
      distribution.payout_status !== PayoutStatus.PENDING ||
      distribution.tip.status !== TipStatus.COMPLETED ||
      !distribution.tip.paid_at
    ) {
      return { eligible_now: false, hold_reason: null, eligible_at: null };
    }

    // Locked into an invoice-backed PayoutRequest: payable, but only through
    // that request once an admin approves it.
    if (distribution.payout_request_id) {
      return { eligible_now: false, hold_reason: 'PAYOUT_REQUESTED', eligible_at: null };
    }

    const holdWindowEligibleAt = new Date(distribution.tip.paid_at.getTime() + holdWindowHours * 60 * 60 * 1000);

    if (distribution.tip.paid_at > holdCutoff) {
      return { eligible_now: false, hold_reason: 'HOLD_WINDOW', eligible_at: holdWindowEligibleAt };
    }

    if (!distribution.tip.payment_transaction?.processor_fee_confirmed) {
      return { eligible_now: false, hold_reason: 'FEE_NOT_CONFIRMED', eligible_at: null };
    }

    return { eligible_now: true, hold_reason: null, eligible_at: null };
  }

  private async summarizePendingDistributions(storeId: string, holdCutoff: Date, holdWindowHours: number) {
    const pendingWhere = { tip: { store_id: storeId }, payout_status: PayoutStatus.PENDING };
    const eligibleWhere = eligibleDistributionsWhere(storeId, holdCutoff);
    // Locked into an open PayoutRequest — payable money that is waiting on
    // an admin, not on time. Reported separately so the dashboard never shows
    // the same euros as both "eligible now" and "under review".
    const requestedWhere = {
      tip: { store_id: storeId },
      payout_status: PayoutStatus.PENDING,
      payout_request_id: { not: null },
    };

    const [pendingTotal, eligibleTotal, requestedTotal, earliestHeld] = await Promise.all([
      this.prisma.tipDistribution.aggregate({ where: pendingWhere, _sum: { amount: true } }),
      this.prisma.tipDistribution.aggregate({ where: eligibleWhere, _sum: { amount: true } }),
      this.prisma.tipDistribution.aggregate({ where: requestedWhere, _sum: { amount: true } }),
      // The next distribution to clear the hold window — an ETA is only
      // knowable for that reason, not for fee-confirmation holds, so this
      // deliberately only looks at still-within-the-window distributions.
      this.prisma.tipDistribution.findFirst({
        where: {
          payout_status: PayoutStatus.PENDING,
          tip: { store_id: storeId, status: TipStatus.COMPLETED, paid_at: { gt: holdCutoff } },
        },
        orderBy: { tip: { paid_at: 'asc' } },
        select: { tip: { select: { paid_at: true } } },
      }),
    ]);

    const nextEligibleAt = earliestHeld?.tip.paid_at
      ? new Date(earliestHeld.tip.paid_at.getTime() + holdWindowHours * 60 * 60 * 1000)
      : null;

    return {
      pending_total_amount: pendingTotal._sum.amount ?? 0,
      eligible_total_amount: eligibleTotal._sum.amount ?? 0,
      requested_total_amount: requestedTotal._sum.amount ?? 0,
      hold_window_hours: holdWindowHours,
      next_eligible_at: nextEligibleAt,
    };
  }
}
