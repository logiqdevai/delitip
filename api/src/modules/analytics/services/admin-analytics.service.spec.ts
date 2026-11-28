import { AdminAnalyticsService } from './admin-analytics.service';

describe('AdminAnalyticsService', () => {
    let service: AdminAnalyticsService;
    let prisma: any;

    beforeEach(() => {
        prisma = {
            tip: { groupBy: jest.fn().mockResolvedValue([]) },
            paymentTransaction: {
                groupBy: jest.fn().mockResolvedValue([]),
                findMany: jest.fn().mockResolvedValue([]),
            },
            tipDistribution: { findMany: jest.fn().mockResolvedValue([]) },
            payout: { groupBy: jest.fn().mockResolvedValue([]) },
            user: { count: jest.fn().mockResolvedValue(0) },
            store: { count: jest.fn().mockResolvedValue(0) },
            organization: { count: jest.fn().mockResolvedValue(0) },
            payoutAccount: { count: jest.fn().mockResolvedValue(0) },
        };

        service = new AdminAnalyticsService(prisma);
    });

    describe('overview — processing_fees_total', () => {
        it('falls back to the estimated fee when Viva never confirmed it (the common case)', async () => {
            prisma.tip.groupBy.mockResolvedValue([
                { currency: 'EUR', _sum: { amount: 1000 }, _count: { _all: 1 }, _avg: { amount: 1000 } },
            ]);
            prisma.paymentTransaction.findMany.mockResolvedValue([
                { currency: 'EUR', processor_fee_confirmed: false, processor_fee_confirmed_amount: null, processor_fee_estimated: 15 },
            ]);

            const result = await service.overview({ period: '30d' });

            expect(prisma.paymentTransaction.findMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: expect.objectContaining({
                        OR: [{ processor_fee_confirmed: true }, { processor_fee_estimated: { not: null } }],
                    }),
                }),
            );
            expect(result.totals.processing_fees_total).toBe(15);
        });

        it('uses the confirmed amount instead of the estimate once Viva confirms it', async () => {
            prisma.tip.groupBy.mockResolvedValue([
                { currency: 'EUR', _sum: { amount: 1000 }, _count: { _all: 1 }, _avg: { amount: 1000 } },
            ]);
            prisma.paymentTransaction.findMany.mockResolvedValue([
                { currency: 'EUR', processor_fee_confirmed: true, processor_fee_confirmed_amount: 12, processor_fee_estimated: 15 },
            ]);

            const result = await service.overview({ period: '30d' });

            expect(result.totals.processing_fees_total).toBe(12);
        });

        it('sums per currency across multiple transactions instead of overwriting', async () => {
            prisma.tip.groupBy.mockResolvedValue([
                { currency: 'EUR', _sum: { amount: 2000 }, _count: { _all: 2 }, _avg: { amount: 1000 } },
            ]);
            prisma.paymentTransaction.findMany.mockResolvedValue([
                { currency: 'EUR', processor_fee_confirmed: false, processor_fee_confirmed_amount: null, processor_fee_estimated: 15 },
                { currency: 'EUR', processor_fee_confirmed: true, processor_fee_confirmed_amount: 12, processor_fee_estimated: 15 },
            ]);

            const result = await service.overview({ period: '30d' });

            expect(result.totals.processing_fees_total).toBe(27);
        });

        it('treats a null estimate on an unconfirmed row as zero, not a crash', async () => {
            prisma.tip.groupBy.mockResolvedValue([
                { currency: 'EUR', _sum: { amount: 1000 }, _count: { _all: 1 }, _avg: { amount: 1000 } },
            ]);
            prisma.paymentTransaction.findMany.mockResolvedValue([
                { currency: 'EUR', processor_fee_confirmed: false, processor_fee_confirmed_amount: null, processor_fee_estimated: null },
            ]);

            const result = await service.overview({ period: '30d' });

            expect(result.totals.processing_fees_total).toBe(0);
        });
    });

    describe('overview — payout fees and net profit', () => {
        it('subtracts the payout transfer fees from platform revenue to give net profit', async () => {
            prisma.paymentTransaction.groupBy.mockResolvedValue([
                { currency: 'EUR', _sum: { commission_amount: 300 } },
            ]);
            prisma.payout.groupBy.mockImplementation(async (args: any) =>
                args._sum.provider_fee ? [{ currency: 'EUR', _sum: { provider_fee: 100 } }] : [],
            );

            const result = await service.overview({ period: '30d' });

            expect(prisma.payout.groupBy).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: expect.objectContaining({ provider_fee: { not: null } }),
                    _sum: { provider_fee: true },
                }),
            );
            expect(result.totals.payout_fees_total).toBe(100);
            expect(result.totals.platform_net_profit).toBe(200);
        });

        it('equals platform revenue when no payout fees were charged', async () => {
            prisma.paymentTransaction.groupBy.mockResolvedValue([
                { currency: 'EUR', _sum: { commission_amount: 300 } },
            ]);

            const result = await service.overview({ period: '30d' });

            expect(result.totals.payout_fees_total).toBe(0);
            expect(result.totals.platform_net_profit).toBe(300);
        });
    });

    describe('overview — derived fee percentages', () => {
        it('computes weighted fee percentages and net distributable total from the aggregate sums', async () => {
            prisma.tip.groupBy.mockResolvedValue([
                { currency: 'EUR', _sum: { amount: 1000 }, _count: { _all: 1 }, _avg: { amount: 1000 } },
            ]);
            prisma.paymentTransaction.groupBy.mockResolvedValue([
                { currency: 'EUR', _sum: { commission_amount: 30 } },
            ]);
            prisma.paymentTransaction.findMany.mockResolvedValue([
                { currency: 'EUR', processor_fee_confirmed: false, processor_fee_confirmed_amount: null, processor_fee_estimated: 40 },
            ]);

            const result = await service.overview({ period: '30d' });

            expect(result.totals.platform_net_revenue).toBe(30);
            expect(result.totals.platform_fee_percentage).toBe(3);
            expect(result.totals.processing_fees_total).toBe(40);
            expect(result.totals.payment_fee_percentage).toBe(4);
            expect(result.totals.total_fee_total).toBe(70);
            expect(result.totals.total_fee_percentage).toBe(7);
            expect(result.totals.net_distributable_total).toBe(930);
        });

        it('leaves the fee percentages at zero when there is no gross revenue to divide by', async () => {
            const result = await service.overview({ period: '30d' });

            expect(result.totals.platform_fee_percentage).toBe(0);
            expect(result.totals.payment_fee_percentage).toBe(0);
            expect(result.totals.total_fee_percentage).toBe(0);
            expect(result.totals.net_distributable_total).toBe(0);
        });
    });
});
