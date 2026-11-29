import { Body, Controller, Get, Param, Post, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { TipsService } from './services/tips.service';
import { CreatePublicTipDto } from './dto/create-public-tip.dto';

@ApiTags('Public — Tips')
@Controller('public/tips')
export class PublicTipsController {
    constructor(private readonly tipsService: TipsService) { }

    @Post()
    @ApiOperation({ summary: 'Start a tip checkout after scanning a QR code — no account required. Returns a Viva checkout URL to redirect to.' })
    create(@Body() dto: CreatePublicTipDto, @Req() req?: Request) {
        // The payer's real address/user agent: `trust proxy` is set in main.ts.
        return this.tipsService.createPublicTip(dto, {
            ip: req?.ip,
            userAgent: req?.headers['user-agent'],
        });
    }

    @Get(':id/status')
    @ApiOperation({ summary: 'Poll a tip\'s payment status after returning from Viva checkout' })
    getStatus(@Param('id') id: string) {
        return this.tipsService.getPublicStatus(id);
    }

    @Get('by-order-code/:orderCode')
    @ApiOperation({
        summary:
            'Resolve Viva\'s order-code redirect param back to a tip id — fallback path for the checkout-return page when sessionStorage is unavailable',
    })
    getByOrderCode(@Param('orderCode') orderCode: string) {
        return this.tipsService.resolveTipIdByOrderCode(orderCode);
    }
}
