import {
  DistributionPayoutMode,
  Prisma,
  PayoutExecutionStatus,
  PayoutStatus,
  SettlementStatus,
  TipStatus,
} from 'generated/prisma';
import { PaymentWebhooksService } from './payment-webhooks.service';
import { VivaWebhookEventTypeId } from '../interfaces/viva-webhook-event-types.interface';

function uniqueConstraintError() {
    return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: '7.0.0',
        meta: { target: ['message_id'] },
    });
}

describe('PaymentWebhooksService', () => {
    let service: PaymentWebhooksService;
    let prisma: any;
    let vivaTransactions: any;
    let platformFinanceConfig: any;
    let tipsService: any;
    let payoutAccountsService: any;
    let configService: any;
    let analytics: any;

    beforeEach(() => {
        prisma = {
            webhookEvent: { create: jest.fn(), update: jest.fn(), findFirst: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
            tip: { findUnique: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
            paymentTransaction: { update: jest.fn(), findFirst: jest.fn() },
            distributionRuleRecipient: { findMany: jest.fn().mockResolvedValue([]) },
            distributionRule: { findUnique: jest.fn().mockResolvedValue(null) },
            tipDistribution: { createMany: jest.fn(), updateMany: jest.fn(), findMany: jest.fn().mockResolvedValue([]), update: jest.fn() },
            refund: { findUnique: jest.fn(), update: jest.fn() },
            payout: { findFirst: jest.fn(), findMany: jest.fn(), update: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
            payoutRequest: { updateMany: jest.fn() },
            payoutAccount: { findFirst: jest.fn() },
            providerFee: { upsert: jest.fn() },
            $transaction: jest.fn((arg) => (Array.isArray(arg) ? Promise.all(arg) : arg(prisma))),
        };
        vivaTransactions = { getTransaction: jest.fn() };
        platformFinanceConfig = {
            getProcessorFeeEstimatePercentage: jest.fn().mockResolvedValue(1.5),
            getProcessorFeeEstimateFixedAmount: jest.fn().mockResolvedValue(24),
            isTipPayoutsStoreOnly: jest.fn().mockResolvedValue(false),
        };
        tipsService = { triggerPerformanceChangeAlert: jest.fn().mockResolvedValue(undefined) };
        payoutAccountsService = { promoteIfVerified: jest.fn().mockResolvedValue(undefined) };

        configService = { get: jest.fn().mockReturnValue('test') };

        analytics = { track: jest.fn() };

        service = new PaymentWebhooksService(prisma, vivaTransactions, platformFinanceConfig, tipsService, payoutAccountsService, configService, analytics);
        prisma.webhookEvent.create.mockResolvedValue({ id: 'we1' });
    });

    describe('process (idempotency)', () => {
        it('records a new WebhookEvent and dispatches processing', async () => {
            const payload = { EventTypeId: 99999, MessageId: 'm1', EventData: {} };

            await service.process(payload as any);

            expect(prisma.webhookEvent.create).toHaveBeenCalledWith(
                expect.objectContaining({ data: expect.objectContaining({ message_id: 'm1', event_type_id: 99999 }) }),
            );
            expect(prisma.webhookEvent.update).toHaveBeenCalledWith(
                expect.objectContaining({ where: { id: 'we1' }, data: expect.objectContaining({ processed_at: expect.any(Date) }) }),
            );
        });

        it('no-ops silently when the MessageId was already recorded', async () => {
            prisma.webhookEvent.create.mockRejectedValue(uniqueConstraintError());

            await service.process({ EventTypeId: 1796, MessageId: 'duplicate', EventData: {} } as any);

            expect(vivaTransactions.getTransaction).not.toHaveBeenCalled();
            expect(prisma.webhookEvent.update).not.toHaveBeenCalled();
        });

        it('rethrows non-P2002 errors from the WebhookEvent insert', async () => {
            prisma.webhookEvent.create.mockRejectedValue(new Error('db down'));

            await expect(service.process({ EventTypeId: 1796, MessageId: 'm1' } as any)).rejects.toThrow('db down');
        });

        it('records a processing_error instead of throwing when dispatch fails', async () => {
            vivaTransactions.getTransaction.mockRejectedValue(new Error('viva unreachable'));

            await service.process({ EventTypeId: 1796, MessageId: 'm1', EventData: { TransactionId: 't1' } } as any);

            expect(prisma.webhookEvent.update).toHaveBeenCalledWith(
                expect.objectContaining({ data: expect.objectContaining({ processing_error: 'viva unreachable' }) }),
            );
        });
    });

    describe('applyVerifiedTransaction (1796 payment created)', () => {
        // Viva's checkout v2 GET /transactions/{id} reports `amount` in major
        // currency units (confirmed against a real response: 20.00 for a
        // €20.00 tip) — 10 here represents a €10.00 charge against a 1000
        // (minor-unit) gross_amount.
        const transaction = {
            merchantTrns: 'tip1',
            statusId: 'F',
            amount: 10,
            orderCode: 123,
            authorizationId: 'auth1',
        };

        it('is a no-op when no matching Tip/PaymentTransaction is found', async () => {
            prisma.tip.findUnique.mockResolvedValue(null);

            await service.applyVerifiedTransaction(transaction as any);

            expect(prisma.$transaction).not.toHaveBeenCalled();
        });

        it('is a no-op when the tip is already COMPLETED (duplicate delivery / sweep race)', async () => {
            prisma.tip.findUnique.mockResolvedValue({
                id: 'tip1',
                status: TipStatus.COMPLETED,
                payment_transaction: { tip_amount: 1000, gross_amount: 1000 },
            });

            await service.applyVerifiedTransaction(transaction as any);

            expect(prisma.$transaction).not.toHaveBeenCalled();
        });

        it('does not transition state when the Viva status is not a success state', async () => {
            prisma.tip.findUnique.mockResolvedValue({
                id: 'tip1',
                status: TipStatus.CREATED,
                payment_transaction: { id: 'pt1', tip_amount: 1000, gross_amount: 1000 },
            });

            await service.applyVerifiedTransaction({ ...transaction, statusId: 'A' } as any);

            expect(prisma.tip.update).not.toHaveBeenCalled();
        });

        it('does not transition state on an amount mismatch', async () => {
            prisma.tip.findUnique.mockResolvedValue({
                id: 'tip1',
                status: TipStatus.CREATED,
                payment_transaction: { id: 'pt1', tip_amount: 2000, gross_amount: 2000 },
            });

            await service.applyVerifiedTransaction(transaction as any);

            expect(prisma.tip.update).not.toHaveBeenCalled();
        });

        it('completes the tip, finalizes the PaymentTransaction, and freezes distributions on the net amount', async () => {
            prisma.tip.findUnique.mockResolvedValue({
                id: 'tip1',
                status: TipStatus.CREATED,
                distribution_rule_id: null,
                selected_employee_ids: null,
                employee_id: null,
                payment_transaction: { id: 'pt1', tip_amount: 1000, gross_amount: 1000, commission_amount: 50 },
            });

            await service.applyVerifiedTransaction(transaction as any);

            expect(prisma.tip.update).toHaveBeenCalledWith(
                expect.objectContaining({ where: { id: 'tip1' }, data: expect.objectContaining({ status: TipStatus.COMPLETED }) }),
            );
            expect(prisma.paymentTransaction.update).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { id: 'pt1' },
                    data: expect.objectContaining({ status: 'SUCCEEDED', processor_fee_estimated: 39, processor_fee_fixed_used: 24, net_distributable_amount: 911 }),
                }),
            );
            // no recipients configured -> falls back to 100% STORE
            expect(prisma.tipDistribution.createMany).toHaveBeenCalledWith({
                data: [expect.objectContaining({ recipient_type: 'STORE', amount: 911 })],
            });
            expect(tipsService.triggerPerformanceChangeAlert).toHaveBeenCalled();
        });

        it('tracks tip_completed once, with a deterministic event id for browser/server dedup', async () => {
            prisma.tip.findUnique.mockResolvedValue({
                id: 'tip1',
                store_id: 'store1',
                amount: 1000,
                currency: 'EUR',
                customer_email: 'a@b.com',
                customer_user_id: null,
                tracking_context: {
                    ip: '1.2.3.4',
                    user_agent: 'UA',
                    fbp: 'fb.1.2.3',
                    fbc: 'fb.1.2.4',
                    ga_client_id: '111.222',
                    source_url: 'https://delitip.com/q/1',
                    injected: 'ignored',
                },
                status: TipStatus.CREATED,
                distribution_rule_id: null,
                selected_employee_ids: null,
                employee_id: null,
                payment_transaction: { id: 'pt1', tip_amount: 1000, gross_amount: 1000, commission_amount: 50 },
            });

            await service.applyVerifiedTransaction(transaction as any);

            expect(analytics.track).toHaveBeenCalledTimes(1);
            expect(analytics.track).toHaveBeenCalledWith(
                expect.objectContaining({
                    name: 'tip_completed',
                    eventId: 'tip_completed_tip1',
                    value: 10,
                    currency: 'EUR',
                    sourceUrl: 'https://delitip.com/q/1',
                    user: expect.objectContaining({
                        email: 'a@b.com',
                        userId: undefined,
                        ip: '1.2.3.4',
                        userAgent: 'UA',
                        fbp: 'fb.1.2.3',
                        fbc: 'fb.1.2.4',
                        gaClientId: '111.222',
                    }),
                }),
            );
        });

        it('does not track tip_completed for an already completed tip', async () => {
            prisma.tip.findUnique.mockResolvedValue({
                id: 'tip1',
                status: TipStatus.COMPLETED,
                payment_transaction: { tip_amount: 1000, gross_amount: 1000 },
            });

            await service.applyVerifiedTransaction(transaction as any);

            expect(analytics.track).not.toHaveBeenCalled();
        });

        it('freezes the payout_mode of the rule onto each distribution and marks pooled employee shares as owed', async () => {
            prisma.tip.findUnique.mockResolvedValue({
                id: 'tip1',
                status: TipStatus.CREATED,
                distribution_rule_id: 'rule1',
                selected_employee_ids: ['emp1'],
                employee_id: 'emp1',
                payment_transaction: { id: 'pt1', tip_amount: 1000, gross_amount: 1000, commission_amount: 50 },
            });
            prisma.distributionRule.findUnique.mockResolvedValue({
                id: 'rule1',
                payout_mode: DistributionPayoutMode.VIA_STORE,
                recipients: [
                    { recipient_type: 'EMPLOYEE', employee_id: 'emp1', percentage: 70, sort_order: 0 },
                    { recipient_type: 'STORE', employee_id: null, percentage: 30, sort_order: 1 },
                ],
            });

            await service.applyVerifiedTransaction(transaction as any);

            expect(prisma.tipDistribution.createMany).toHaveBeenCalledWith({
                data: [
                    expect.objectContaining({
                        recipient_type: 'EMPLOYEE',
                        employee_id: 'emp1',
                        payout_mode: DistributionPayoutMode.VIA_STORE,
                        settlement_status: SettlementStatus.OWED,
                    }),
                    // The Store's own share is never owed to anyone.
                    expect.objectContaining({
                        recipient_type: 'STORE',
                        payout_mode: DistributionPayoutMode.VIA_STORE,
                        settlement_status: SettlementStatus.NOT_REQUIRED,
                    }),
                ],
            });
        });

        it('leaves distributions under a DIRECT rule unowed', async () => {
            prisma.tip.findUnique.mockResolvedValue({
                id: 'tip1',
                status: TipStatus.CREATED,
                distribution_rule_id: 'rule1',
                selected_employee_ids: ['emp1'],
                employee_id: 'emp1',
                payment_transaction: { id: 'pt1', tip_amount: 1000, gross_amount: 1000, commission_amount: 50 },
            });
            prisma.distributionRule.findUnique.mockResolvedValue({
                id: 'rule1',
                payout_mode: DistributionPayoutMode.DIRECT,
                recipients: [{ recipient_type: 'EMPLOYEE', employee_id: 'emp1', percentage: 100, sort_order: 0 }],
            });

            await service.applyVerifiedTransaction(transaction as any);

            expect(prisma.tipDistribution.createMany).toHaveBeenCalledWith({
                data: [
                    expect.objectContaining({
                        payout_mode: DistributionPayoutMode.DIRECT,
                        settlement_status: SettlementStatus.NOT_REQUIRED,
                    }),
                ],
            });
        });

        it('pools every share to the Store under a DIRECT rule while tips are store-only', async () => {
            platformFinanceConfig.isTipPayoutsStoreOnly.mockResolvedValue(true);
            prisma.tip.findUnique.mockResolvedValue({
                id: 'tip1',
                status: TipStatus.CREATED,
                distribution_rule_id: 'rule1',
                selected_employee_ids: ['emp1'],
                employee_id: 'emp1',
                payment_transaction: { id: 'pt1', tip_amount: 1000, gross_amount: 1000, commission_amount: 50 },
            });
            prisma.distributionRule.findUnique.mockResolvedValue({
                id: 'rule1',
                payout_mode: DistributionPayoutMode.DIRECT,
                recipients: [{ recipient_type: 'EMPLOYEE', employee_id: 'emp1', percentage: 100, sort_order: 0 }],
            });

            await service.applyVerifiedTransaction(transaction as any);

            expect(prisma.tipDistribution.createMany).toHaveBeenCalledWith({
                data: [
                    expect.objectContaining({
                        payout_mode: DistributionPayoutMode.VIA_STORE,
                        settlement_status: SettlementStatus.OWED,
                    }),
                ],
            });
        });

        it('converts major-unit transaction.amount to minor units before comparing (regression: was never matching any real payment)', async () => {
            prisma.tip.findUnique.mockResolvedValue({
                id: 'tip1',
                status: TipStatus.CREATED,
                distribution_rule_id: null,
                selected_employee_ids: null,
                employee_id: null,
                payment_transaction: { id: 'pt1', tip_amount: 2000, gross_amount: 2000, commission_amount: 100 },
            });

            await service.applyVerifiedTransaction({ ...transaction, amount: 20 } as any);

            expect(prisma.tip.update).toHaveBeenCalledWith(
                expect.objectContaining({ where: { id: 'tip1' }, data: expect.objectContaining({ status: TipStatus.COMPLETED }) }),
            );
        });

        it('excludes VAT from net_distributable_amount — VAT is retained by the platform, never split with store/employee', async () => {
            prisma.tip.findUnique.mockResolvedValue({
                id: 'tip1',
                status: TipStatus.CREATED,
                distribution_rule_id: null,
                selected_employee_ids: null,
                employee_id: null,
                // tip_amount 1000 + 24% VAT (240) = gross_amount 1240, matching the charged transaction.
                payment_transaction: { id: 'pt1', tip_amount: 1000, gross_amount: 1240, commission_amount: 50 },
            });

            // processorFeeEstimated = round(1240 * 1.5 / 100) + 24 = 43
            // netDistributableAmount = tip_amount(1000) - (commission(50) + processorFee(43)) = 907
            await service.applyVerifiedTransaction({ ...transaction, amount: 12.4 } as any);

            expect(prisma.paymentTransaction.update).toHaveBeenCalledWith(
                expect.objectContaining({
                    data: expect.objectContaining({ processor_fee_estimated: 43, net_distributable_amount: 907 }),
                }),
            );
            expect(prisma.tipDistribution.createMany).toHaveBeenCalledWith({
                data: [expect.objectContaining({ recipient_type: 'STORE', amount: 907 })],
            });
        });
    });

    describe('1798 transaction failed', () => {
        it('marks the Tip and PaymentTransaction FAILED', async () => {
            vivaTransactions.getTransaction.mockResolvedValue({ merchantTrns: 'tip1', statusId: 'E' });
            prisma.tip.findUnique.mockResolvedValue({
                id: 'tip1',
                status: TipStatus.CREATED,
                payment_transaction: { id: 'pt1' },
            });

            await service.process({
                EventTypeId: VivaWebhookEventTypeId.TRANSACTION_FAILED,
                MessageId: 'm2',
                EventData: { TransactionId: 't1' },
            } as any);

            expect(prisma.tip.update).toHaveBeenCalledWith({ where: { id: 'tip1' }, data: { status: TipStatus.FAILED } });
        });
    });

    describe('1799 transaction price calculated', () => {
        it('records the confirmed processor fee and net amount', async () => {
            prisma.paymentTransaction.findFirst.mockResolvedValue({
                id: 'pt1',
                tip_amount: 1000,
                gross_amount: 1000,
                commission_amount: 50,
                platform_fee_percentage: 5,
            });

            await service.process({
                EventTypeId: VivaWebhookEventTypeId.TRANSACTION_PRICE_CALCULATED,
                MessageId: 'm3',
                EventData: { TransactionId: 't1', TotalCommission: 0.2 },
            } as any);

            expect(prisma.paymentTransaction.update).toHaveBeenCalledWith({
                where: { id: 'pt1' },
                data: {
                    processor_fee_confirmed_amount: 20,
                    processor_fee_confirmed: true,
                    payment_fee_percentage: 2,
                    total_fee_amount: 70,
                    total_fee_percentage: 7,
                    total_fee_percentage_sum: 7,
                    net_distributable_amount: 930,
                },
            });
        });

        it('resolves the payment through the transaction merchantTrns when it has no GUID yet, and records the ids', async () => {
            prisma.paymentTransaction.findFirst
                .mockResolvedValueOnce(null)
                .mockResolvedValueOnce({
                    id: 'pt1',
                    tip_id: 'tip1',
                    provider_transaction_id: null,
                    provider_authorization_id: null,
                    tip_amount: 200,
                    gross_amount: 200,
                    commission_amount: 10,
                    platform_fee_percentage: 5,
                });
            vivaTransactions.getTransaction.mockResolvedValue({ merchantTrns: 'tip1', authorizationId: '870189' });

            await service.process({
                EventTypeId: VivaWebhookEventTypeId.TRANSACTION_PRICE_CALCULATED,
                MessageId: 'm12',
                EventData: { TransactionId: 'guid1', TotalCommission: 0.31 },
            } as any);

            expect(vivaTransactions.getTransaction).toHaveBeenCalledWith('guid1');
            expect(prisma.paymentTransaction.findFirst).toHaveBeenLastCalledWith({ where: { tip_id: 'tip1' } });
            expect(prisma.paymentTransaction.update).toHaveBeenCalledWith({
                where: { id: 'pt1' },
                data: { provider_transaction_id: 'guid1', provider_authorization_id: '870189' },
            });
            expect(prisma.paymentTransaction.update).toHaveBeenCalledWith(
                expect.objectContaining({ data: expect.objectContaining({ processor_fee_confirmed_amount: 31, net_distributable_amount: 159 }) }),
            );
        });

        it('records a processing_error when no payment can be found, so it shows in the webhook log', async () => {
            prisma.paymentTransaction.findFirst.mockResolvedValue(null);
            vivaTransactions.getTransaction.mockResolvedValue({ merchantTrns: 'unknown-tip' });

            await service.process({
                EventTypeId: VivaWebhookEventTypeId.TRANSACTION_PRICE_CALCULATED,
                MessageId: 'm13',
                EventData: { TransactionId: 'guid1', TotalCommission: 0.31 },
            } as any);

            expect(prisma.webhookEvent.update).toHaveBeenCalledWith(
                expect.objectContaining({ data: expect.objectContaining({ processing_error: expect.stringContaining('No PaymentTransaction found') }) }),
            );
        });

        describe('re-splitting distributions on the confirmed fee', () => {
            const paymentTransaction = {
                id: 'pt1',
                tip_id: 'tip1',
                tip_amount: 1000,
                gross_amount: 1000,
                commission_amount: 50,
                platform_fee_percentage: 5,
            };
            const line = (id: string, percentage: number, amount: number, overrides: object = {}) => ({
                id,
                percentage,
                amount,
                payout_status: PayoutStatus.PENDING,
                payout_id: null,
                payout_request_id: null,
                settlement_id: null,
                ...overrides,
            });
            const send = () =>
                service.process({
                    EventTypeId: VivaWebhookEventTypeId.TRANSACTION_PRICE_CALCULATED,
                    MessageId: 'm20',
                    EventData: { TransactionId: 't1', TotalCommission: 0.2 },
                } as any);

            it('re-splits untouched lines on the confirmed net using their frozen percentages', async () => {
                prisma.paymentTransaction.findFirst.mockResolvedValue(paymentTransaction);
                // estimate said net 911 (70/30 split); confirmed fee 20 -> net 930
                prisma.tipDistribution.findMany.mockResolvedValue([line('d1', 70, 638), line('d2', 30, 273)]);

                await send();

                expect(prisma.tipDistribution.update).toHaveBeenCalledWith({ where: { id: 'd1' }, data: { amount: 651 } });
                expect(prisma.tipDistribution.update).toHaveBeenCalledWith({ where: { id: 'd2' }, data: { amount: 279 } });
            });

            it('leaves the split alone once any line is claimed by a payout', async () => {
                prisma.paymentTransaction.findFirst.mockResolvedValue(paymentTransaction);
                prisma.tipDistribution.findMany.mockResolvedValue([
                    line('d1', 70, 638, { payout_status: PayoutStatus.PAID, payout_id: 'po1' }),
                    line('d2', 30, 273),
                ]);

                await send();

                expect(prisma.tipDistribution.update).not.toHaveBeenCalled();
            });

            it('does nothing when the lines already add up to the confirmed net', async () => {
                prisma.paymentTransaction.findFirst.mockResolvedValue(paymentTransaction);
                prisma.tipDistribution.findMany.mockResolvedValue([line('d1', 100, 930)]);

                await send();

                expect(prisma.tipDistribution.update).not.toHaveBeenCalled();
            });
        });

        it('leaves processor_fee_confirmed unset when no fee field can be extracted', async () => {
            prisma.paymentTransaction.findFirst.mockResolvedValue({ id: 'pt1', tip_amount: 1000, gross_amount: 1000, commission_amount: 50 });

            await service.process({
                EventTypeId: VivaWebhookEventTypeId.TRANSACTION_PRICE_CALCULATED,
                MessageId: 'm4',
                EventData: { TransactionId: 't1' },
            } as any);

            expect(prisma.paymentTransaction.update).not.toHaveBeenCalled();
            expect(prisma.webhookEvent.update).toHaveBeenCalledWith(
                expect.objectContaining({ data: expect.objectContaining({ processing_error: expect.stringContaining('TotalCommission') }) }),
            );
        });

        it('excludes VAT from net_distributable_amount when confirming the processor fee', async () => {
            prisma.paymentTransaction.findFirst.mockResolvedValue({
                id: 'pt1',
                tip_amount: 1000,
                gross_amount: 1240, // 1000 tip + 240 VAT (24%)
                commission_amount: 50,
                platform_fee_percentage: 5,
            });

            await service.process({
                EventTypeId: VivaWebhookEventTypeId.TRANSACTION_PRICE_CALCULATED,
                MessageId: 'm11',
                EventData: { TransactionId: 't1', TotalCommission: 0.43 },
            } as any);

            // totalFeeAmount = commission(50) + confirmedFee(43) = 93
            // netDistributableAmount = tip_amount(1000) - 93 = 907, never grossAmount(1240) - 93
            expect(prisma.paymentTransaction.update).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { id: 'pt1' },
                    data: expect.objectContaining({ net_distributable_amount: 907 }),
                }),
            );
        });
    });

    describe('1799 arriving before the 1796 (race)', () => {
        it('keeps an already-confirmed real fee instead of overwriting it with the estimate', async () => {
            prisma.tip.findUnique.mockResolvedValue({
                id: 'tip1',
                status: TipStatus.CREATED,
                distribution_rule_id: null,
                selected_employee_ids: null,
                employee_id: null,
                payment_transaction: {
                    id: 'pt1',
                    tip_amount: 1000,
                    gross_amount: 1000,
                    commission_amount: 50,
                    processor_fee_confirmed: true,
                    processor_fee_confirmed_amount: 20,
                },
            });

            await service.applyVerifiedTransaction({ merchantTrns: 'tip1', statusId: 'F', amount: 10, orderCode: 1 } as any, 'guid1');

            // confirmed fee 20 -> net 1000 - 50 - 20 = 930 (the 1.5% + 24 estimate would give 911)
            const data = prisma.paymentTransaction.update.mock.calls[0][0].data;
            expect(data).toEqual(expect.objectContaining({ provider_transaction_id: 'guid1', net_distributable_amount: 930 }));
            expect(data).not.toHaveProperty('processor_fee_confirmed');
            expect(prisma.tipDistribution.createMany).toHaveBeenCalledWith({
                data: [expect.objectContaining({ amount: 930 })],
            });
        });
    });

    describe('confirmProcessorFeeManually', () => {
        const succeeded = {
            id: 'pt1',
            tip_id: 'tip1',
            status: 'SUCCEEDED',
            processor_fee_confirmed: false,
            tip_amount: 200,
            gross_amount: 248,
            commission_amount: 10,
            platform_fee_percentage: 5,
        };

        it('confirms the fee and re-splits like the webhook does', async () => {
            prisma.paymentTransaction.findFirst.mockResolvedValue(succeeded);

            await service.confirmProcessorFeeManually('tip1', 32);

            expect(prisma.paymentTransaction.update).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { id: 'pt1' },
                    data: expect.objectContaining({ processor_fee_confirmed: true, processor_fee_confirmed_amount: 32, net_distributable_amount: 158 }),
                }),
            );
        });

        it('rejects a payment that is already confirmed', async () => {
            prisma.paymentTransaction.findFirst.mockResolvedValue({ ...succeeded, processor_fee_confirmed: true });

            await expect(service.confirmProcessorFeeManually('tip1', 32)).rejects.toThrow('already confirmed');
            expect(prisma.paymentTransaction.update).not.toHaveBeenCalled();
        });

        it('rejects a payment that has not succeeded', async () => {
            prisma.paymentTransaction.findFirst.mockResolvedValue({ ...succeeded, status: 'CREATED' });

            await expect(service.confirmProcessorFeeManually('tip1', 32)).rejects.toThrow('succeeded');
        });
    });

    describe('1797 reversal created', () => {
        it('confirms the matching local Refund', async () => {
            prisma.refund.findUnique.mockResolvedValue({ id: 'refund1' });

            await service.process({
                EventTypeId: VivaWebhookEventTypeId.TRANSACTION_REVERSAL_CREATED,
                MessageId: 'm5',
                EventData: { MerchantTrns: 'refund1' },
            } as any);

            expect(prisma.refund.update).toHaveBeenCalledWith({ where: { id: 'refund1' }, data: { provider_status: 'CONFIRMED' } });
        });
    });

    describe('4865 order updated (customer cancelled checkout)', () => {
        it('cancels a still-in-flight tip found via MerchantTrns', async () => {
            prisma.tip.findUnique.mockResolvedValue({
                id: 'tip1',
                status: TipStatus.CREATED,
                payment_transaction: { id: 'pt1' },
            });

            await service.process({
                EventTypeId: VivaWebhookEventTypeId.ORDER_UPDATED,
                MessageId: 'm8',
                EventData: { MerchantTrns: 'tip1', OrderCode: 123, IsCancelled: true },
            } as any);

            expect(prisma.tip.findUnique).toHaveBeenCalledWith(
                expect.objectContaining({ where: { id: 'tip1' } }),
            );
            expect(prisma.tip.update).toHaveBeenCalledWith({ where: { id: 'tip1' }, data: { status: TipStatus.CANCELLED } });
            expect(prisma.paymentTransaction.update).toHaveBeenCalledWith({
                where: { id: 'pt1' },
                data: { status: 'CANCELLED' },
            });
        });

        it('falls back to looking the tip up by order code when MerchantTrns is missing', async () => {
            prisma.tip.findFirst.mockResolvedValue({
                id: 'tip1',
                status: TipStatus.PROCESSING,
                payment_transaction: { id: 'pt1' },
            });

            await service.process({
                EventTypeId: VivaWebhookEventTypeId.ORDER_UPDATED,
                MessageId: 'm9',
                EventData: { OrderCode: 456, IsCancelled: true },
            } as any);

            expect(prisma.tip.findFirst).toHaveBeenCalledWith(
                expect.objectContaining({ where: { payment_transaction: { provider_order_code: '456' } } }),
            );
            expect(prisma.tip.update).toHaveBeenCalledWith({ where: { id: 'tip1' }, data: { status: TipStatus.CANCELLED } });
        });

        it('is a no-op when IsCancelled is not true', async () => {
            await service.process({
                EventTypeId: VivaWebhookEventTypeId.ORDER_UPDATED,
                MessageId: 'm10',
                EventData: { MerchantTrns: 'tip1', IsCancelled: false },
            } as any);

            expect(prisma.tip.update).not.toHaveBeenCalled();
        });

        it('never overrides a tip that already reached a terminal status', async () => {
            prisma.tip.findUnique.mockResolvedValue({
                id: 'tip1',
                status: TipStatus.COMPLETED,
                payment_transaction: { id: 'pt1' },
            });

            await service.process({
                EventTypeId: VivaWebhookEventTypeId.ORDER_UPDATED,
                MessageId: 'm11',
                EventData: { MerchantTrns: 'tip1', IsCancelled: true },
            } as any);

            expect(prisma.tip.update).not.toHaveBeenCalled();
        });
    });

    describe('769 bank transfer executed', () => {
        // Shape of a real production 769: carries both ids and no success flag.
        const executed769 = {
            CommandId: 'cmd-send',
            BankCommandId: 'cmd-fee',
            WalletTransactionId: 'wtx1',
            Amount: 3.17,
            Fee: 0.5,
            IsInstant: false,
        };

        it('matches the Payout on CommandId (and BankCommandId as fallback), not BankCommandId alone', async () => {
            prisma.payout.findFirst.mockResolvedValue({ id: 'payout1', status: PayoutExecutionStatus.PROCESSING });

            await service.process({
                EventTypeId: VivaWebhookEventTypeId.COMMAND_BANK_TRANSFER_EXECUTED,
                MessageId: 'm6',
                EventData: executed769,
            } as any);

            expect(prisma.payout.findFirst).toHaveBeenCalledWith({
                where: { provider_transfer_id: { in: ['cmd-send', 'cmd-fee'] } },
            });
        });

        it('completes the Payout and marks its distributions PAID', async () => {
            prisma.payout.findFirst.mockResolvedValue({ id: 'payout1', status: PayoutExecutionStatus.PROCESSING });

            await service.process({
                EventTypeId: VivaWebhookEventTypeId.COMMAND_BANK_TRANSFER_EXECUTED,
                MessageId: 'm6',
                EventData: executed769,
            } as any);

            expect(prisma.payout.update).toHaveBeenCalledWith(
                expect.objectContaining({ where: { id: 'payout1' }, data: expect.objectContaining({ status: PayoutExecutionStatus.COMPLETED }) }),
            );
            expect(prisma.tipDistribution.updateMany).toHaveBeenCalledWith(
                expect.objectContaining({ where: { payout_id: 'payout1' }, data: expect.objectContaining({ payout_status: PayoutStatus.PAID }) }),
            );
        });

        it('leaves an already-resolved Payout alone', async () => {
            prisma.payout.findFirst.mockResolvedValue({ id: 'payout1', status: PayoutExecutionStatus.FAILED });

            await service.process({
                EventTypeId: VivaWebhookEventTypeId.COMMAND_BANK_TRANSFER_EXECUTED,
                MessageId: 'm6',
                EventData: executed769,
            } as any);

            expect(prisma.payout.update).not.toHaveBeenCalled();
        });

        it('records a processing_error when no Payout matches, instead of silently marking it processed', async () => {
            prisma.payout.findFirst.mockResolvedValue(null);

            await service.process({
                EventTypeId: VivaWebhookEventTypeId.COMMAND_BANK_TRANSFER_EXECUTED,
                MessageId: 'm7',
                EventData: executed769,
            } as any);

            expect(prisma.webhookEvent.update).toHaveBeenCalledWith({
                where: { id: 'we1' },
                data: { processing_error: expect.stringContaining('cmd-send') },
            });
            expect(prisma.payout.update).not.toHaveBeenCalled();
        });
    });

    describe('2054 account transaction created', () => {
        const reversal = { SubTypeId: 30, ParentId: 'wtx1', Amount: 3.17, StatusId: 'F' };

        it('ignores wallet movements that are not a bank-transfer reversal', async () => {
            await service.process({
                EventTypeId: VivaWebhookEventTypeId.ACCOUNT_TRANSACTION_CREATED,
                MessageId: 'm20',
                EventData: { SubTypeId: 22, ParentId: 'x', Amount: 10 },
            } as any);

            expect(prisma.webhookEvent.findFirst).not.toHaveBeenCalled();
            expect(prisma.webhookEvent.update).toHaveBeenCalledWith(
                expect.objectContaining({ data: expect.objectContaining({ processed_at: expect.any(Date) }) }),
            );
        });

        it('fails the Payout found through the 769 whose WalletTransactionId is the ParentId, even if already COMPLETED', async () => {
            prisma.webhookEvent.findFirst.mockResolvedValue({
                payload: { EventData: { CommandId: 'cmd-send', BankCommandId: 'cmd-fee', WalletTransactionId: 'wtx1' } },
            });
            prisma.payout.findFirst.mockResolvedValue({ id: 'payout1', status: PayoutExecutionStatus.COMPLETED });

            await service.process({
                EventTypeId: VivaWebhookEventTypeId.ACCOUNT_TRANSACTION_CREATED,
                MessageId: 'm21',
                EventData: reversal,
            } as any);

            expect(prisma.webhookEvent.findFirst).toHaveBeenCalledWith({
                where: {
                    event_type_id: VivaWebhookEventTypeId.COMMAND_BANK_TRANSFER_EXECUTED,
                    payload: { path: ['EventData', 'WalletTransactionId'], equals: 'wtx1' },
                },
            });
            expect(prisma.payout.updateMany).toHaveBeenCalledWith({
                where: { id: 'payout1', status: { in: [PayoutExecutionStatus.PROCESSING, PayoutExecutionStatus.COMPLETED] } },
                data: expect.objectContaining({ status: PayoutExecutionStatus.FAILED, executed_at: null }),
            });
            expect(prisma.tipDistribution.updateMany).toHaveBeenCalledWith({
                where: { payout_id: 'payout1' },
                data: { payout_status: PayoutStatus.PENDING, payout_id: null, paid_out_at: null },
            });
            // An approved payout request that produced this payout goes back
            // to the admin queue, with its distributions still locked to it.
            expect(prisma.payoutRequest.updateMany).toHaveBeenCalledWith({
                where: { payout_id: 'payout1', status: 'APPROVED' },
                data: expect.objectContaining({ status: 'PENDING_REVIEW', payout_id: null }),
            });
        });

        it('does nothing further when the Payout was already failed (duplicate reversal)', async () => {
            prisma.webhookEvent.findFirst.mockResolvedValue({
                payload: { EventData: { CommandId: 'cmd-send', WalletTransactionId: 'wtx1' } },
            });
            prisma.payout.findFirst.mockResolvedValue({ id: 'payout1', status: PayoutExecutionStatus.FAILED });
            prisma.payout.updateMany.mockResolvedValue({ count: 0 });

            await service.process({
                EventTypeId: VivaWebhookEventTypeId.ACCOUNT_TRANSACTION_CREATED,
                MessageId: 'm22',
                EventData: reversal,
            } as any);

            expect(prisma.tipDistribution.updateMany).not.toHaveBeenCalled();
            expect(prisma.payoutRequest.updateMany).not.toHaveBeenCalled();
        });

        it('records a processing_error when the matching 769 has not been received', async () => {
            prisma.webhookEvent.findFirst.mockResolvedValue(null);

            await service.process({
                EventTypeId: VivaWebhookEventTypeId.ACCOUNT_TRANSACTION_CREATED,
                MessageId: 'm23',
                EventData: reversal,
            } as any);

            expect(prisma.webhookEvent.update).toHaveBeenCalledWith({
                where: { id: 'we1' },
                data: { processing_error: expect.stringContaining('wtx1') },
            });
            expect(prisma.payout.updateMany).not.toHaveBeenCalled();
        });
    });

    describe('2054 bank-transfer debit (no 769 sent)', () => {
        const debit = { SubTypeId: 30, ParentId: null, Amount: -3.17, StatusId: 'F' };
        const send = (id: string) =>
            service.process({
                EventTypeId: VivaWebhookEventTypeId.ACCOUNT_TRANSACTION_CREATED,
                MessageId: id,
                EventData: debit,
            } as any);

        it('completes the single PROCESSING payout with the same amount', async () => {
            prisma.payout.findMany.mockResolvedValue([{ id: 'payout1' }]);

            await send('m30');

            expect(prisma.payout.findMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { status: PayoutExecutionStatus.PROCESSING, provider_transfer_id: { not: null }, amount: 317 },
                }),
            );
            expect(prisma.payout.update).toHaveBeenCalledWith({
                where: { id: 'payout1' },
                data: { status: PayoutExecutionStatus.COMPLETED, executed_at: expect.any(Date) },
            });
            expect(prisma.tipDistribution.updateMany).toHaveBeenCalledWith({
                where: { payout_id: 'payout1' },
                data: { payout_status: PayoutStatus.PAID, paid_out_at: expect.any(Date) },
            });
        });

        it('records a processing_error instead of guessing when the match is ambiguous', async () => {
            prisma.payout.findMany.mockResolvedValue([{ id: 'a' }, { id: 'b' }]);

            await send('m31');

            expect(prisma.payout.update).not.toHaveBeenCalled();
            expect(prisma.webhookEvent.update).toHaveBeenCalledWith({
                where: { id: 'we1' },
                data: { processing_error: expect.stringContaining('found 2') },
            });
        });
    });

    describe('2054 provider fee debits', () => {
        it('records a Viva billing fee as a ProviderFee, positive minor units with its period', async () => {
            await service.process({
                EventTypeId: VivaWebhookEventTypeId.ACCOUNT_TRANSACTION_CREATED,
                MessageId: 'm40',
                EventData: {
                    TypeId: 20,
                    SubTypeId: 223,
                    Amount: -4.99,
                    Tag: 'account-plan-sub',
                    CurrencyCode: '978',
                    ParentId: 'parent1',
                    WalletTransactionId: 'wtx-fee-1',
                    Description: 'Billing Fee - Ecommerce Zero (2026-08-31 - 2026-09-29)',
                },
            } as any);

            expect(prisma.providerFee.upsert).toHaveBeenCalledWith({
                where: { provider_transaction_id: 'wtx-fee-1' },
                update: {},
                create: expect.objectContaining({
                    provider_transaction_id: 'wtx-fee-1',
                    parent_transaction_id: 'parent1',
                    category: 'BILLING_FEE',
                    amount: 499,
                    currency: 'EUR',
                    tag: 'account-plan-sub',
                    sub_type_id: 223,
                    period_from: new Date('2026-08-31T00:00:00Z'),
                    period_to: new Date('2026-09-29T00:00:00Z'),
                }),
            });
        });

        it('does not record reserve/unreserve obligations (holds, not charges)', async () => {
            await service.process({
                EventTypeId: VivaWebhookEventTypeId.ACCOUNT_TRANSACTION_CREATED,
                MessageId: 'm41',
                EventData: { TypeId: 32, SubTypeId: 157, Amount: -2, WalletTransactionId: 'wtx-hold', Description: 'Reserve Obligation - Extra Web Source Fee' },
            } as any);

            expect(prisma.providerFee.upsert).not.toHaveBeenCalled();
        });
    });

    describe('768 bank transfer created', () => {
        it('fills in the payout transfer fee (minor units) only where it is still unknown', async () => {
            await service.process({
                EventTypeId: VivaWebhookEventTypeId.COMMAND_BANK_TRANSFER_CREATED,
                MessageId: 'm42',
                EventData: { CommandId: 'cmd-send', BankCommandId: 'cmd-fee', Fee: 0.5 },
            } as any);

            expect(prisma.payout.updateMany).toHaveBeenCalledWith({
                where: { provider_transfer_id: { in: ['cmd-send', 'cmd-fee'] }, provider_fee: null },
                data: { provider_fee: 50 },
            });
        });
    });

    describe('retryFailedBankTransferEvents', () => {
        it('re-dispatches errored 769/2054 events oldest first and clears the error once applied', async () => {
            prisma.webhookEvent.findMany.mockResolvedValue([
                {
                    id: 'we-769',
                    payload: {
                        EventTypeId: VivaWebhookEventTypeId.COMMAND_BANK_TRANSFER_EXECUTED,
                        MessageId: 'm30',
                        EventData: { CommandId: 'cmd-send', WalletTransactionId: 'wtx1' },
                    },
                },
            ]);
            prisma.payout.findFirst.mockResolvedValue({ id: 'payout1', status: PayoutExecutionStatus.PROCESSING });

            const result = await service.retryFailedBankTransferEvents();

            expect(prisma.webhookEvent.findMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: expect.objectContaining({
                        processed_at: null,
                        processing_error: { not: null },
                        event_type_id: { in: [769, 2054] },
                    }),
                    orderBy: { created_at: 'asc' },
                }),
            );
            expect(prisma.payout.update).toHaveBeenCalledWith(
                expect.objectContaining({ data: expect.objectContaining({ status: PayoutExecutionStatus.COMPLETED }) }),
            );
            expect(prisma.webhookEvent.update).toHaveBeenCalledWith({
                where: { id: 'we-769' },
                data: { processed_at: expect.any(Date), processing_error: null },
            });
            expect(result).toEqual({ recovered: 1 });
        });

        it('keeps the event errored when it still cannot be matched', async () => {
            prisma.webhookEvent.findMany.mockResolvedValue([
                {
                    id: 'we-769',
                    payload: {
                        EventTypeId: VivaWebhookEventTypeId.COMMAND_BANK_TRANSFER_EXECUTED,
                        MessageId: 'm31',
                        EventData: { CommandId: 'cmd-unknown' },
                    },
                },
            ]);
            prisma.payout.findFirst.mockResolvedValue(null);

            const result = await service.retryFailedBankTransferEvents();

            expect(prisma.webhookEvent.update).toHaveBeenCalledWith({
                where: { id: 'we-769' },
                data: { processing_error: expect.stringContaining('cmd-unknown') },
            });
            expect(result).toEqual({ recovered: 0 });
        });
    });

    describe('8193/8194 connected-account status changed', () => {
        it('looks up the PayoutAccount by connected_account_id and re-verifies it, never trusting the payload', async () => {
            prisma.payoutAccount.findFirst.mockResolvedValue({ id: 'pa1', connected_account_id: 'acc_1' });

            await service.process({
                EventTypeId: VivaWebhookEventTypeId.ACCOUNT_VERIFICATION_STATUS_CHANGED,
                MessageId: 'm8',
                EventData: { AccountId: 'acc_1' },
            } as any);

            expect(prisma.payoutAccount.findFirst).toHaveBeenCalledWith({ where: { connected_account_id: 'acc_1' } });
            expect(payoutAccountsService.promoteIfVerified).toHaveBeenCalledWith({ id: 'pa1', connected_account_id: 'acc_1' });
        });

        it('no-ops when no PayoutAccount matches the connected account id', async () => {
            prisma.payoutAccount.findFirst.mockResolvedValue(null);

            await service.process({
                EventTypeId: VivaWebhookEventTypeId.ACCOUNT_CONNECTED,
                MessageId: 'm9',
                EventData: { AccountId: 'acc_unknown' },
            } as any);

            expect(payoutAccountsService.promoteIfVerified).not.toHaveBeenCalled();
        });

        it('no-ops when EventData carries no account id', async () => {
            await service.process({
                EventTypeId: VivaWebhookEventTypeId.ACCOUNT_CONNECTED,
                MessageId: 'm10',
                EventData: {},
            } as any);

            expect(prisma.payoutAccount.findFirst).not.toHaveBeenCalled();
        });
    });

    describe('8448 connected-account transfer created', () => {
        it('completes the Payout and marks its distributions PAID', async () => {
            prisma.payout.findFirst.mockResolvedValue({ id: 'payout1', status: PayoutExecutionStatus.PROCESSING });

            await service.process({
                EventTypeId: VivaWebhookEventTypeId.TRANSFER_CREATED,
                MessageId: 'm11',
                EventData: { TransferId: 'tr_1' },
            } as any);

            expect(prisma.payout.findFirst).toHaveBeenCalledWith({ where: { provider_transfer_id: 'tr_1' } });
            expect(prisma.payout.update).toHaveBeenCalledWith(
                expect.objectContaining({ where: { id: 'payout1' }, data: expect.objectContaining({ status: PayoutExecutionStatus.COMPLETED }) }),
            );
            expect(prisma.tipDistribution.updateMany).toHaveBeenCalledWith(
                expect.objectContaining({ where: { payout_id: 'payout1' }, data: expect.objectContaining({ payout_status: PayoutStatus.PAID }) }),
            );
        });

        it('no-ops when no Payout matches the transfer id', async () => {
            prisma.payout.findFirst.mockResolvedValue(null);

            await service.process({
                EventTypeId: VivaWebhookEventTypeId.TRANSFER_CREATED,
                MessageId: 'm12',
                EventData: { TransferId: 'tr_unknown' },
            } as any);

            expect(prisma.payout.update).not.toHaveBeenCalled();
        });

        it('does not re-complete a Payout that is no longer PROCESSING', async () => {
            prisma.payout.findFirst.mockResolvedValue({ id: 'payout1', status: PayoutExecutionStatus.COMPLETED });

            await service.process({
                EventTypeId: VivaWebhookEventTypeId.TRANSFER_CREATED,
                MessageId: 'm13',
                EventData: { TransferId: 'tr_1' },
            } as any);

            expect(prisma.payout.update).not.toHaveBeenCalled();
        });
    });
});
