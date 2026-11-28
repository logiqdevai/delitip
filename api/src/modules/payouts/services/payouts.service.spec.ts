import { BadRequestException } from '@nestjs/common';
import { DistributionPayoutMode, DistributionRecipientType, OrganizationRole, PayoutAccountStatus, PayoutExecutionStatus, PayoutStatus, TipStatus } from 'generated/prisma';
import { PayoutsService } from './payouts.service';

const user = { id: 'owner1', role: 'USER' };

describe('PayoutsService', () => {
    let service: PayoutsService;
    let prisma: any;
    let accessControl: any;
    let platformFinanceConfig: any;
    let vivaConfig: any;
    let vivaBankTransfers: any;
    let payoutAccountsService: any;
    let connectedAccountsProvider: any;

    beforeEach(() => {
        prisma = {
            tipDistribution: {
                findMany: jest.fn().mockResolvedValue([]),
                findFirst: jest.fn().mockResolvedValue(null),
                updateMany: jest.fn(),
                aggregate: jest.fn().mockResolvedValue({ _sum: { amount: 0 } }),
                groupBy: jest.fn().mockResolvedValue([]),
                count: jest.fn().mockResolvedValue(0),
            },
            payoutAccount: { findUnique: jest.fn(), update: jest.fn(), findUniqueOrThrow: jest.fn() },
            employee: { findUnique: jest.fn() },
            store: { findUnique: jest.fn().mockResolvedValue({ primary_language: 'EN' }) },
            payout: { create: jest.fn(), delete: jest.fn(), update: jest.fn(), findUniqueOrThrow: jest.fn(), findMany: jest.fn(), count: jest.fn() },
            tip: { findMany: jest.fn().mockResolvedValue([]) },
            $transaction: jest.fn((fn) => fn(prisma)),
        };
        accessControl = { assertStoreAccess: jest.fn() };
        platformFinanceConfig = {
            getPayoutHoldWindowHours: jest.fn().mockResolvedValue(48),
            isPayoutInvoiceRequired: jest.fn().mockResolvedValue(false),
        };
        vivaConfig = { getWalletId: jest.fn().mockReturnValue(999) };
        vivaBankTransfers = {
            getBankAccount: jest.fn(),
            getInstructionTypes: jest.fn().mockResolvedValue({ instructionTypes: [1] }),
            createBankTransferFee: jest.fn().mockResolvedValue({ bankCommandId: 'fee-cmd-1', fee: 0.5 }),
            executeBankTransfer: jest.fn().mockResolvedValue({ commandId: 'exec-cmd-1' }),
        };
        payoutAccountsService = {
            // Default: pass the account through unchanged, matching
            // PayoutAccountsService.promoteIfVerified's no-op behavior when
            // the account isn't PENDING.
            promoteIfVerified: jest.fn((account: any) => Promise.resolve(account)),
        };
        connectedAccountsProvider = {
            createTransfer: jest.fn(),
        };

        service = new PayoutsService(
            prisma,
            accessControl,
            platformFinanceConfig,
            vivaConfig,
            vivaBankTransfers,
            payoutAccountsService,
            connectedAccountsProvider,
        );
    });

    const storeDistribution = (overrides: Partial<any> = {}) => ({
        id: 'dist1',
        recipient_type: DistributionRecipientType.STORE,
        employee_id: null,
        amount: 500,
        tip: { currency: 'EUR' },
        ...overrides,
    });

    it('requires OWNER-level store access', async () => {
        prisma.tipDistribution.findMany.mockResolvedValue([]);

        await service.run(user, 'store1', {});

        expect(accessControl.assertStoreAccess).toHaveBeenCalledWith(user, 'store1', [OrganizationRole.OWNER]);
    });

    it('throws BadRequestException when VIVA_WALLET_ID is not configured', async () => {
        vivaConfig.getWalletId.mockReturnValue(undefined);

        await expect(service.run(user, 'store1', {})).rejects.toThrow(BadRequestException);
    });

    it('skips the store recipient with NO_PAYOUT_ACCOUNT when none exists', async () => {
        prisma.tipDistribution.findMany.mockResolvedValue([storeDistribution()]);
        prisma.payoutAccount.findUnique.mockResolvedValue(null);

        const result = await service.run(user, 'store1', {});

        expect(result.skipped_recipients).toEqual([
            { recipient_type: DistributionRecipientType.STORE, employee_id: undefined, reason: 'NO_PAYOUT_ACCOUNT' },
        ]);
        expect(prisma.payout.create).not.toHaveBeenCalled();
    });

    it('routes an employee share earned under a VIA_STORE rule to the Store, not the employee', async () => {
        prisma.tipDistribution.findMany.mockResolvedValue([
            storeDistribution({ id: 'own', amount: 200 }),
            storeDistribution({
                id: 'pooled',
                recipient_type: DistributionRecipientType.EMPLOYEE,
                employee_id: 'emp1',
                payout_mode: DistributionPayoutMode.VIA_STORE,
                amount: 800,
            }),
        ]);
        prisma.payoutAccount.findUnique.mockResolvedValue({ id: 'pa1', status: PayoutAccountStatus.ACTIVE, bank_account_id: 'bank1' });
        prisma.payout.create.mockResolvedValue({ id: 'payout1', amount: 1000, currency: 'EUR' });
        prisma.tipDistribution.updateMany.mockResolvedValue({ count: 2 });
        prisma.payout.findUniqueOrThrow.mockResolvedValue({ id: 'payout1', amount: 1000 });
        prisma.payout.update.mockImplementation(async ({ data }: any) => ({ id: 'payout1', ...data }));

        const result = await service.run(user, 'store1', {});

        // One transfer, to the Store's own account, covering both shares.
        expect(prisma.employee.findUnique).not.toHaveBeenCalled();
        expect(prisma.payoutAccount.findUnique).toHaveBeenCalledWith({ where: { store_id: 'store1' } });
        expect(prisma.payout.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({ recipient_type: DistributionRecipientType.STORE, amount: 1000 }),
            }),
        );
        expect(prisma.tipDistribution.updateMany).toHaveBeenCalledWith(
            expect.objectContaining({ where: expect.objectContaining({ id: { in: ['own', 'pooled'] } }) }),
        );
        expect(result.payouts).toHaveLength(1);
        expect(result.skipped_recipients).toEqual([]);
    });

    it('still pays an employee share earned under a DIRECT rule to the employee', async () => {
        prisma.tipDistribution.findMany.mockResolvedValue([
            storeDistribution({
                id: 'direct',
                recipient_type: DistributionRecipientType.EMPLOYEE,
                employee_id: 'emp1',
                payout_mode: DistributionPayoutMode.DIRECT,
            }),
        ]);
        prisma.employee.findUnique.mockResolvedValue({ id: 'emp1', user_id: 'u9' });
        prisma.payoutAccount.findUnique.mockResolvedValue(null);

        const result = await service.run(user, 'store1', {});

        expect(prisma.payoutAccount.findUnique).toHaveBeenCalledWith({ where: { user_id: 'u9' } });
        expect(result.skipped_recipients).toEqual([
            { recipient_type: DistributionRecipientType.EMPLOYEE, employee_id: 'emp1', reason: 'NO_PAYOUT_ACCOUNT' },
        ]);
    });

    it('skips the Store group with INVOICE_REQUIRED when invoice-gated payouts are on, but still pays DIRECT employees', async () => {
        platformFinanceConfig.isPayoutInvoiceRequired.mockResolvedValue(true);
        prisma.tipDistribution.findMany.mockResolvedValue([
            storeDistribution({ id: 'own', amount: 500 }),
            storeDistribution({
                id: 'direct',
                recipient_type: DistributionRecipientType.EMPLOYEE,
                employee_id: 'emp1',
                payout_mode: DistributionPayoutMode.DIRECT,
                amount: 300,
            }),
        ]);
        prisma.employee.findUnique.mockResolvedValue({ id: 'emp1', user_id: 'u9' });
        prisma.payoutAccount.findUnique.mockImplementation(async ({ where }: any) =>
            where.user_id ? { id: 'pa-emp', status: PayoutAccountStatus.ACTIVE, bank_account_id: 'bank-emp' } : null,
        );
        prisma.payout.create.mockResolvedValue({ id: 'payout-emp', amount: 300, currency: 'EUR' });
        prisma.tipDistribution.updateMany.mockResolvedValue({ count: 1 });
        prisma.payout.findUniqueOrThrow.mockResolvedValue({ id: 'payout-emp', amount: 300 });
        prisma.payout.update.mockImplementation(async ({ data }: any) => ({ id: 'payout-emp', ...data }));

        const result = await service.run(user, 'store1', {});

        expect(result.skipped_recipients).toEqual([
            { recipient_type: DistributionRecipientType.STORE, reason: 'INVOICE_REQUIRED' },
        ]);
        // The Store's own account is never even looked up — only the employee's.
        expect(prisma.payoutAccount.findUnique).not.toHaveBeenCalledWith({ where: { store_id: 'store1' } });
        expect(result.payouts).toHaveLength(1);
        expect(prisma.payout.create).toHaveBeenCalledTimes(1);
    });

    it('never pays out distributions locked into a payout request', async () => {
        await service.run(user, 'store1', {});

        expect(prisma.tipDistribution.findMany).toHaveBeenCalledWith(
            expect.objectContaining({ where: expect.objectContaining({ payout_request_id: null }) }),
        );
    });

    it('scopes the claim to a payout request when one is given', async () => {
        prisma.payout.create.mockResolvedValue({ id: 'payout1', amount: 500, currency: 'EUR' });
        prisma.tipDistribution.updateMany.mockResolvedValue({ count: 1 });
        prisma.payout.findUniqueOrThrow.mockResolvedValue({ id: 'payout1', amount: 500 });

        await service.claimGroup(
            {
                key: 'STORE',
                recipientType: DistributionRecipientType.STORE,
                storeId: 'store1',
                distributionIds: ['dist1'],
                amount: 500,
                ownShare: 500,
                heldForStaff: 0,
                currency: 'EUR',
            },
            'pa1',
            999,
            'req1',
        );

        expect(prisma.tipDistribution.updateMany).toHaveBeenCalledWith({
            where: { id: { in: ['dist1'] }, payout_id: null, payout_request_id: 'req1', payout_status: PayoutStatus.PENDING },
            data: { payout_id: 'payout1', payout_status: PayoutStatus.PROCESSING },
        });
    });

    it('reports the pooled portion of a Store transfer separately in the preview', async () => {
        prisma.tipDistribution.findMany.mockResolvedValue([
            storeDistribution({ id: 'own', amount: 200 }),
            storeDistribution({
                id: 'pooled',
                recipient_type: DistributionRecipientType.EMPLOYEE,
                employee_id: 'emp1',
                payout_mode: DistributionPayoutMode.VIA_STORE,
                amount: 800,
            }),
        ]);
        prisma.payoutAccount.findUnique.mockResolvedValue({ id: 'pa1', status: PayoutAccountStatus.ACTIVE, bank_account_id: 'bank1' });
        prisma.store.findUnique.mockResolvedValue({ name: 'Kafeneio', primary_language: 'EN' });

        const result = await service.previewEligiblePayouts(user, 'store1');

        expect(result.total_amount).toBe(1000);
        expect(result.total_held_for_staff_amount).toBe(800);
        expect(result.recipients).toEqual([
            expect.objectContaining({
                recipient_type: DistributionRecipientType.STORE,
                amount: 1000,
                own_share_amount: 200,
                held_for_staff_amount: 800,
            }),
        ]);
    });

    it('skips an employee recipient with NO_LINKED_USER when the Employee has no user_id', async () => {
        prisma.tipDistribution.findMany.mockResolvedValue([
            storeDistribution({ id: 'dist2', recipient_type: DistributionRecipientType.EMPLOYEE, employee_id: 'emp1' }),
        ]);
        prisma.employee.findUnique.mockResolvedValue({ id: 'emp1', user_id: null });

        const result = await service.run(user, 'store1', {});

        expect(result.skipped_recipients).toEqual([
            { recipient_type: DistributionRecipientType.EMPLOYEE, employee_id: 'emp1', reason: 'NO_LINKED_USER' },
        ]);
    });

    it('skips the recipient with ACCOUNT_NOT_ACTIVE when the payout account is RESTRICTED', async () => {
        prisma.tipDistribution.findMany.mockResolvedValue([storeDistribution()]);
        prisma.payoutAccount.findUnique.mockResolvedValue({ id: 'pa1', status: PayoutAccountStatus.RESTRICTED, bank_account_id: 'bank1' });

        const result = await service.run(user, 'store1', {});

        expect(result.skipped_recipients[0].reason).toBe('ACCOUNT_NOT_ACTIVE');
    });

    it('claims eligible distributions, executes the bank transfer, and returns the created Payout', async () => {
        prisma.tipDistribution.findMany.mockResolvedValue([storeDistribution()]);
        prisma.payoutAccount.findUnique.mockResolvedValue({ id: 'pa1', status: PayoutAccountStatus.ACTIVE, bank_account_id: 'bank1' });
        prisma.payout.create.mockResolvedValue({ id: 'payout1', amount: 500, currency: 'EUR' });
        prisma.tipDistribution.updateMany.mockResolvedValue({ count: 1 });
        prisma.payout.findUniqueOrThrow.mockResolvedValue({ id: 'payout1', amount: 500 });
        prisma.payout.update.mockImplementation(async ({ data }: any) => ({ id: 'payout1', ...data }));

        const result = await service.run(user, 'store1', {});

        expect(prisma.tipDistribution.updateMany).toHaveBeenCalledWith({
            where: { id: { in: ['dist1'] }, payout_id: null, payout_request_id: null, payout_status: PayoutStatus.PENDING },
            data: { payout_id: 'payout1', payout_status: PayoutStatus.PROCESSING },
        });
        expect(vivaBankTransfers.createBankTransferFee).toHaveBeenCalledWith(
            'bank1',
            // Regression: Viva rejects an array here with 400 "Null options" —
            // it wants a single instruction type, not the whole supported list.
            expect.objectContaining({ amount: 500, walletId: 999, instructionType: 1 }),
        );
        expect(vivaBankTransfers.executeBankTransfer).toHaveBeenCalledWith('bank1', expect.objectContaining({ bankCommandId: 'fee-cmd-1' }));
        expect(result.payouts).toHaveLength(1);
        expect(result.payouts[0]).toEqual(expect.objectContaining({ provider_transfer_id: 'exec-cmd-1', provider_fee: 50 }));
        expect(result.skipped_recipients).toEqual([]);
    });

    it('describes the bank transfer with the payout id, store name and store id', async () => {
        prisma.tipDistribution.findMany.mockResolvedValue([storeDistribution()]);
        prisma.payoutAccount.findUnique.mockResolvedValue({ id: 'pa1', status: PayoutAccountStatus.ACTIVE, bank_account_id: 'bank1' });
        prisma.payout.create.mockResolvedValue({ id: 'payout1', amount: 500, currency: 'EUR' });
        prisma.tipDistribution.updateMany.mockResolvedValue({ count: 1 });
        prisma.payout.findUniqueOrThrow.mockResolvedValue({ id: 'payout1', amount: 500, store_id: 'store1', employee_id: null });
        prisma.payout.update.mockImplementation(async ({ data }: any) => ({ id: 'payout1', ...data }));
        prisma.store.findUnique.mockResolvedValue({ name: 'Καφέ Λίμνη', primary_language: 'EN' });

        await service.run(user, 'store1', {});

        expect(vivaBankTransfers.executeBankTransfer).toHaveBeenCalledWith(
            'bank1',
            expect.objectContaining({ description: 'Delitip payout payout1 - Store Kafe Limni (store1)' }),
        );
    });

    it('falls back to the first supported instruction type when the account does not support Shared (1)', async () => {
        prisma.tipDistribution.findMany.mockResolvedValue([storeDistribution()]);
        prisma.payoutAccount.findUnique.mockResolvedValue({ id: 'pa1', status: PayoutAccountStatus.ACTIVE, bank_account_id: 'bank1' });
        prisma.payout.create.mockResolvedValue({ id: 'payout1', amount: 500, currency: 'EUR' });
        prisma.tipDistribution.updateMany.mockResolvedValue({ count: 1 });
        prisma.payout.findUniqueOrThrow.mockResolvedValue({ id: 'payout1', amount: 500 });
        prisma.payout.update.mockImplementation(async ({ data }: any) => ({ id: 'payout1', ...data }));
        vivaBankTransfers.getInstructionTypes.mockResolvedValue({ instructionTypes: [2] });

        await service.run(user, 'store1', {});

        expect(vivaBankTransfers.createBankTransferFee).toHaveBeenCalledWith(
            'bank1',
            expect.objectContaining({ instructionType: 2 }),
        );
    });

    it('executes a connected-account transfer (no fee quote) when the payout account is CONNECTED_ACCOUNT', async () => {
        prisma.tipDistribution.findMany.mockResolvedValue([storeDistribution()]);
        prisma.payoutAccount.findUnique.mockResolvedValue({
            id: 'pa1',
            status: PayoutAccountStatus.ACTIVE,
            payout_method: 'CONNECTED_ACCOUNT',
            bank_account_id: null,
            connected_account_id: 'acc_1',
        });
        prisma.payout.create.mockResolvedValue({ id: 'payout1', amount: 500, currency: 'EUR' });
        prisma.tipDistribution.updateMany.mockResolvedValue({ count: 1 });
        prisma.payout.findUniqueOrThrow.mockResolvedValue({ id: 'payout1', amount: 500 });
        prisma.payout.update.mockImplementation(async ({ data }: any) => ({ id: 'payout1', ...data }));
        connectedAccountsProvider.createTransfer.mockResolvedValue({ transferId: 'tr_1' });

        const result = await service.run(user, 'store1', {});

        expect(connectedAccountsProvider.createTransfer).toHaveBeenCalledWith({
            connectedAccountId: 'acc_1',
            amount: 500,
            description: 'Delitip payout payout1',
        });
        expect(vivaBankTransfers.getInstructionTypes).not.toHaveBeenCalled();
        expect(vivaBankTransfers.createBankTransferFee).not.toHaveBeenCalled();
        expect(result.payouts[0]).toEqual(expect.objectContaining({ provider_transfer_id: 'tr_1', provider_fee: null }));
        expect(result.skipped_recipients).toEqual([]);
    });

    it('skips with ACCOUNT_NOT_ACTIVE when a CONNECTED_ACCOUNT payout account has no connected_account_id yet', async () => {
        prisma.tipDistribution.findMany.mockResolvedValue([storeDistribution()]);
        prisma.payoutAccount.findUnique.mockResolvedValue({
            id: 'pa1',
            status: PayoutAccountStatus.ACTIVE,
            payout_method: 'CONNECTED_ACCOUNT',
            bank_account_id: null,
            connected_account_id: null,
        });

        const result = await service.run(user, 'store1', {});

        expect(result.skipped_recipients[0].reason).toBe('ACCOUNT_NOT_ACTIVE');
        expect(prisma.payout.create).not.toHaveBeenCalled();
    });

    it('marks the Payout FAILED and releases the claim when the connected-account transfer fails', async () => {
        prisma.tipDistribution.findMany.mockResolvedValue([storeDistribution()]);
        prisma.payoutAccount.findUnique.mockResolvedValue({
            id: 'pa1',
            status: PayoutAccountStatus.ACTIVE,
            payout_method: 'CONNECTED_ACCOUNT',
            bank_account_id: null,
            connected_account_id: 'acc_1',
        });
        prisma.payout.create.mockResolvedValue({ id: 'payout1', amount: 500, currency: 'EUR' });
        prisma.tipDistribution.updateMany.mockResolvedValue({ count: 1 });
        prisma.payout.findUniqueOrThrow.mockResolvedValue({ id: 'payout1', amount: 500 });
        prisma.payout.update.mockImplementation(async ({ data }: any) => ({ id: 'payout1', ...data }));
        connectedAccountsProvider.createTransfer.mockRejectedValue(new Error('provider rejected transfer'));

        const result = await service.run(user, 'store1', {});

        expect(prisma.payout.update).toHaveBeenCalledWith(
            expect.objectContaining({ data: expect.objectContaining({ status: PayoutExecutionStatus.FAILED }) }),
        );
        expect(result.skipped_recipients[0].reason).toBe('TRANSFER_FAILED');
    });

    it('deletes the just-created Payout and skips the group when the claim loses a race (count 0)', async () => {
        prisma.tipDistribution.findMany.mockResolvedValue([storeDistribution()]);
        prisma.payoutAccount.findUnique.mockResolvedValue({ id: 'pa1', status: PayoutAccountStatus.ACTIVE, bank_account_id: 'bank1' });
        prisma.payout.create.mockResolvedValue({ id: 'payout1' });
        prisma.tipDistribution.updateMany.mockResolvedValue({ count: 0 });

        const result = await service.run(user, 'store1', {});

        expect(prisma.payout.delete).toHaveBeenCalledWith({ where: { id: 'payout1' } });
        expect(vivaBankTransfers.executeBankTransfer).not.toHaveBeenCalled();
        expect(result.payouts).toHaveLength(0);
    });

    it('marks the Payout FAILED and releases the claim back to PENDING when the bank transfer fails', async () => {
        prisma.tipDistribution.findMany.mockResolvedValue([storeDistribution()]);
        prisma.payoutAccount.findUnique.mockResolvedValue({ id: 'pa1', status: PayoutAccountStatus.ACTIVE, bank_account_id: 'bank1' });
        prisma.payout.create.mockResolvedValue({ id: 'payout1', amount: 500, currency: 'EUR' });
        prisma.tipDistribution.updateMany.mockResolvedValue({ count: 1 });
        prisma.payout.findUniqueOrThrow.mockResolvedValue({ id: 'payout1', amount: 500 });
        vivaBankTransfers.executeBankTransfer.mockRejectedValue(new Error('bank rejected transfer'));
        prisma.payout.update.mockImplementation(async ({ data }: any) => ({ id: 'payout1', ...data }));

        const result = await service.run(user, 'store1', {});

        expect(prisma.payout.update).toHaveBeenCalledWith(
            expect.objectContaining({ data: expect.objectContaining({ status: PayoutExecutionStatus.FAILED }) }),
        );
        expect(prisma.tipDistribution.updateMany).toHaveBeenCalledWith(
            expect.objectContaining({ where: { payout_id: 'payout1' }, data: { payout_id: null, payout_status: PayoutStatus.PENDING } }),
        );
        expect(result.skipped_recipients[0].reason).toBe('TRANSFER_FAILED');
    });

    it('filters eligibility by store, COMPLETED tip, confirmed fee, PENDING/unclaimed, and the hold window', async () => {
        await service.run(user, 'store1', {});

        expect(prisma.tipDistribution.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: expect.objectContaining({
                    payout_id: null,
                    payout_request_id: null,
                    payout_status: PayoutStatus.PENDING,
                    tip: expect.objectContaining({
                        store_id: 'store1',
                        status: TipStatus.COMPLETED,
                        payment_transaction: { processor_fee_confirmed: true },
                    }),
                }),
            }),
        );
    });

    describe('runManualForTips', () => {
        const manualDistribution = (overrides: Partial<any> = {}, tipOverrides: Partial<any> = {}) => ({
            id: 'dist1',
            tip_id: 'tip1',
            recipient_type: DistributionRecipientType.STORE,
            employee_id: null,
            payout_mode: DistributionPayoutMode.DIRECT,
            payout_id: null,
            payout_request_id: null,
            payout_status: PayoutStatus.PENDING,
            amount: 158,
            tip: {
                store_id: 'store1',
                currency: 'EUR',
                status: TipStatus.COMPLETED,
                payment_transaction: { processor_fee_confirmed: true },
                ...tipOverrides,
            },
            ...overrides,
        });

        it('pays a confirmed tip that is still inside the hold window', async () => {
            prisma.tip.findMany.mockResolvedValue([{ id: 'tip1' }]);
            prisma.tipDistribution.findMany.mockResolvedValue([manualDistribution()]);
            prisma.payoutAccount.findUnique.mockResolvedValue({ id: 'pa1', status: PayoutAccountStatus.ACTIVE, bank_account_id: 'bank1' });
            prisma.payout.create.mockResolvedValue({ id: 'payout1', amount: 158, currency: 'EUR' });
            prisma.tipDistribution.updateMany.mockResolvedValue({ count: 1 });
            prisma.payout.findUniqueOrThrow.mockResolvedValue({ id: 'payout1', amount: 158 });
            prisma.payout.update.mockImplementation(async ({ data }: any) => ({ id: 'payout1', ...data }));

            const result = await service.runManualForTips(['tip1']);

            expect(prisma.payout.create).toHaveBeenCalledWith(
                expect.objectContaining({ data: expect.objectContaining({ recipient_type: DistributionRecipientType.STORE, amount: 158 }) }),
            );
            expect(vivaBankTransfers.executeBankTransfer).toHaveBeenCalled();
            expect(result.payouts).toHaveLength(1);
            expect(result.skipped_tips).toEqual([]);
        });

        it('skips a tip whose processor fee is not confirmed, without any transfer', async () => {
            prisma.tip.findMany.mockResolvedValue([{ id: 'tip1' }]);
            prisma.tipDistribution.findMany.mockResolvedValue([
                manualDistribution({}, { payment_transaction: { processor_fee_confirmed: false } }),
            ]);

            const result = await service.runManualForTips(['tip1']);

            expect(result.skipped_tips).toEqual([{ tip_id: 'tip1', reason: 'FEE_NOT_CONFIRMED' }]);
            expect(prisma.payout.create).not.toHaveBeenCalled();
        });

        it('skips claimed, requested, unsettled and unknown tips with their reasons', async () => {
            prisma.tip.findMany.mockResolvedValue([{ id: 'claimed' }, { id: 'requested' }, { id: 'open' }]);
            prisma.tipDistribution.findMany.mockResolvedValue([
                manualDistribution({ id: 'd1', tip_id: 'claimed', payout_status: PayoutStatus.PAID, payout_id: 'po1' }),
                manualDistribution({ id: 'd2', tip_id: 'requested', payout_request_id: 'req1' }),
                manualDistribution({ id: 'd3', tip_id: 'open' }, { status: TipStatus.CREATED }),
            ]);

            const result = await service.runManualForTips(['claimed', 'requested', 'open', 'ghost']);

            expect(result.skipped_tips).toEqual(
                expect.arrayContaining([
                    { tip_id: 'ghost', reason: 'TIP_NOT_FOUND' },
                    { tip_id: 'claimed', reason: 'ALREADY_CLAIMED' },
                    { tip_id: 'requested', reason: 'PAYOUT_REQUESTED' },
                    { tip_id: 'open', reason: 'TIP_NOT_COMPLETED' },
                ]),
            );
            expect(prisma.payout.create).not.toHaveBeenCalled();
        });

        it('throws when VIVA_WALLET_ID is not configured', async () => {
            vivaConfig.getWalletId.mockReturnValue(undefined);

            await expect(service.runManualForTips(['tip1'])).rejects.toThrow(BadRequestException);
        });
    });

    describe('previewEligiblePayouts', () => {
        it('requires OWNER-level store access', async () => {
            prisma.tipDistribution.findMany.mockResolvedValue([]);

            await service.previewEligiblePayouts(user, 'store1');

            expect(accessControl.assertStoreAccess).toHaveBeenCalledWith(user, 'store1', [OrganizationRole.OWNER]);
        });

        it('marks the Store row as INVOICE_REQUIRED when invoice-gated payouts are on', async () => {
            platformFinanceConfig.isPayoutInvoiceRequired.mockResolvedValue(true);
            prisma.store.findUnique.mockResolvedValue({ name: 'Artisan Cafe', primary_language: 'EN' });
            prisma.tipDistribution.findMany.mockResolvedValue([storeDistribution({ id: 'dist1', amount: 500 })]);

            const result = await service.previewEligiblePayouts(user, 'store1');

            expect(result.recipients).toEqual([
                expect.objectContaining({
                    recipient_type: DistributionRecipientType.STORE,
                    amount: 500,
                    will_be_paid: false,
                    skip_reason: 'INVOICE_REQUIRED',
                }),
            ]);
            expect(result.total_amount).toBe(0);
        });

        it('reports the Store and each employee with their amount and whether they will actually be paid', async () => {
            prisma.store.findUnique.mockResolvedValue({ name: 'Artisan Cafe', primary_language: 'EN' });
            prisma.tipDistribution.findMany.mockResolvedValue([
                storeDistribution({ id: 'dist1', amount: 500 }),
                storeDistribution({
                    id: 'dist2',
                    recipient_type: DistributionRecipientType.EMPLOYEE,
                    employee_id: 'emp1',
                    amount: 300,
                }),
            ]);
            prisma.payoutAccount.findUnique.mockImplementation(async ({ where }: any) =>
                where.store_id
                    ? { id: 'pa-store', status: PayoutAccountStatus.ACTIVE, bank_account_id: 'bank-store' }
                    : null,
            );
            prisma.employee.findUnique.mockResolvedValue({ id: 'emp1', user_id: 'user1', full_name: { en: 'Anna Zoi' } });

            const result = await service.previewEligiblePayouts(user, 'store1');

            expect(result.recipients).toEqual(
                expect.arrayContaining([
                    expect.objectContaining({
                        recipient_type: DistributionRecipientType.STORE,
                        name: 'Artisan Cafe',
                        amount: 500,
                        will_be_paid: true,
                        skip_reason: undefined,
                    }),
                    expect.objectContaining({
                        recipient_type: DistributionRecipientType.EMPLOYEE,
                        employee_id: 'emp1',
                        name: 'Anna Zoi',
                        amount: 300,
                        will_be_paid: false,
                        skip_reason: 'NO_PAYOUT_ACCOUNT',
                    }),
                ]),
            );
            // Only the Store will actually be paid -> total excludes the skipped employee.
            expect(result.total_amount).toBe(500);
        });
    });

    describe('findForStore / findForEmployee', () => {
        it('scopes a store\'s payout history to its own and its employees\' payouts', async () => {
            prisma.payout.findMany.mockResolvedValue([]);
            prisma.payout.count.mockResolvedValue(0);

            await service.findForStore(user, 'store1', { page: 1, limit: 20 } as any);

            expect(accessControl.assertStoreAccess).toHaveBeenCalledWith(user, 'store1', [OrganizationRole.OWNER, OrganizationRole.ACCOUNTANT]);
            expect(prisma.payout.findMany).toHaveBeenCalledWith(
                expect.objectContaining({ where: { OR: [{ store_id: 'store1' }, { employee: { store_id: 'store1' } }] } }),
            );
        });

        it('resolves employee full_name from the translation map before returning', async () => {
            prisma.payout.findMany.mockResolvedValue([
                {
                    id: 'payout1',
                    recipient_type: DistributionRecipientType.EMPLOYEE,
                    employee: {
                        id: 'emp1',
                        full_name: { en: 'Maria Papadopoulou' },
                        store: { primary_language: 'EN' },
                    },
                },
            ]);
            prisma.payout.count.mockResolvedValue(1);

            const result = await service.findForStore(user, 'store1', { page: 1, limit: 20 } as any);

            expect(result.data[0].employee).toEqual({
                id: 'emp1',
                full_name: 'Maria Papadopoulou',
            });
        });

        it('checks self-or-store access for an employee\'s payout history', async () => {
            accessControl.assertEmployeeSelfOrStoreAccess = jest.fn().mockResolvedValue({ isSelf: true });
            prisma.payout.findMany.mockResolvedValue([]);
            prisma.payout.count.mockResolvedValue(0);

            await service.findForEmployee(user, 'emp1', { page: 1, limit: 20 } as any);

            expect(accessControl.assertEmployeeSelfOrStoreAccess).toHaveBeenCalledWith(user, 'emp1');
            expect(prisma.payout.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { employee_id: 'emp1' } }));
        });
    });

    describe('findDistributionsForStore', () => {
        const baseDistribution = (overrides: Partial<any> = {}) => ({
            id: 'dist1',
            recipient_type: DistributionRecipientType.EMPLOYEE,
            payout_status: PayoutStatus.PENDING,
            employee: { id: 'emp1', full_name: { en: 'Maria Papadopoulou' } },
            tip: {
                status: TipStatus.COMPLETED,
                paid_at: new Date('2020-01-01'),
                payment_transaction: { processor_fee_confirmed: true },
            },
            ...overrides,
        });

        beforeEach(() => {
            prisma.tipDistribution.count.mockResolvedValue(1);
            prisma.tipDistribution.aggregate
                .mockResolvedValueOnce({ _sum: { amount: 10 } })
                .mockResolvedValueOnce({ _sum: { amount: 10 } });
            prisma.store.findUnique.mockResolvedValue({ primary_language: 'EN' });
        });

        it('resolves employee full_name from the translation map before returning', async () => {
            prisma.tipDistribution.findMany.mockResolvedValue([baseDistribution()]);

            const result = await service.findDistributionsForStore(user, 'store1', {
                page: 1,
                limit: 20,
            } as any);

            expect(result.data[0].employee).toEqual({
                id: 'emp1',
                full_name: 'Maria Papadopoulou',
            });
        });

        it('marks a fully-cleared distribution eligible now, with no hold reason or ETA', async () => {
            prisma.tipDistribution.findMany.mockResolvedValue([baseDistribution()]);

            const result = await service.findDistributionsForStore(user, 'store1', {
                page: 1,
                limit: 20,
            } as any);

            expect(result.data[0]).toEqual(
                expect.objectContaining({ eligible_now: true, hold_reason: null, eligible_at: null }),
            );
        });

        it('reports HOLD_WINDOW with an ETA (paid_at + hold window) while still within the hold window', async () => {
            const paidAt = new Date(Date.now() - 10 * 60 * 60 * 1000); // 10h ago, well within the 48h default
            prisma.tipDistribution.findMany.mockResolvedValue([
                baseDistribution({ tip: { status: TipStatus.COMPLETED, paid_at: paidAt, payment_transaction: { processor_fee_confirmed: true } } }),
            ]);

            const result = await service.findDistributionsForStore(user, 'store1', {
                page: 1,
                limit: 20,
            } as any);

            expect(result.data[0].eligible_now).toBe(false);
            expect(result.data[0].hold_reason).toBe('HOLD_WINDOW');
            expect(result.data[0].eligible_at).toEqual(new Date(paidAt.getTime() + 48 * 60 * 60 * 1000));
        });

        it('reports FEE_NOT_CONFIRMED with no ETA once past the hold window but the fee is still unconfirmed', async () => {
            prisma.tipDistribution.findMany.mockResolvedValue([
                baseDistribution({
                    tip: { status: TipStatus.COMPLETED, paid_at: new Date('2020-01-01'), payment_transaction: { processor_fee_confirmed: false } },
                }),
            ]);

            const result = await service.findDistributionsForStore(user, 'store1', {
                page: 1,
                limit: 20,
            } as any);

            expect(result.data[0].eligible_now).toBe(false);
            expect(result.data[0].hold_reason).toBe('FEE_NOT_CONFIRMED');
            expect(result.data[0].eligible_at).toBeNull();
        });

        it("includes the store's hold window and the next held distribution's ETA in the summary", async () => {
            prisma.tipDistribution.findMany.mockResolvedValue([baseDistribution()]);
            const paidAt = new Date('2020-01-02T00:00:00.000Z');
            prisma.tipDistribution.findFirst.mockResolvedValue({ tip: { paid_at: paidAt } });

            const result = await service.findDistributionsForStore(user, 'store1', {
                page: 1,
                limit: 20,
            } as any);

            expect(result.summary).toEqual(
                expect.objectContaining({
                    hold_window_hours: 48,
                    next_eligible_at: new Date(paidAt.getTime() + 48 * 60 * 60 * 1000),
                }),
            );
        });
    });
});
