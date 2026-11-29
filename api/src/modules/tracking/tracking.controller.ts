import { Body, Controller, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import { TrackEventDto } from './dto/track-event.dto';
import { TrackingService } from './tracking.service';

@ApiTags('Tracking')
@Controller('tracking')
@UseGuards(ThrottlerGuard)
export class TrackingController {
  constructor(private readonly trackingService: TrackingService) {}

  @Post('events')
  @HttpCode(202)
  // Public endpoint (anonymous visitors), so it is rate limited per client IP.
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: 'Forward a browser event to the server-side ad/analytics providers' })
  @ApiResponse({ status: 202, description: 'Accepted for delivery' })
  track(@Body() dto: TrackEventDto, @Req() req: Request) {
    this.trackingService.track(dto, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
    return { accepted: true };
  }
}
