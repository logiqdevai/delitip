import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsIn,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import { BROWSER_ANALYTICS_EVENT_NAMES } from '@/integrations/analytics/constants/analytics-events.constants';

export class TrackEventDto {
  @ApiProperty({ enum: BROWSER_ANALYTICS_EVENT_NAMES, example: 'tip_checkout_started' })
  @IsIn(BROWSER_ANALYTICS_EVENT_NAMES)
  event_name: string;

  @ApiProperty({
    description: 'Same id the browser pixel used for this event, so Meta can deduplicate the pair',
    example: '5f0c2b3e-6d1a-4b0e-9a55-1f1f2f0a9c11',
  })
  @IsString()
  @Matches(/^[\w:.-]{8,128}$/)
  event_id: string;

  @ApiProperty({ required: false, description: 'Page the event happened on' })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  event_source_url?: string;

  @ApiProperty({ required: false, description: 'Meta _fbp cookie' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  fbp?: string;

  @ApiProperty({ required: false, description: 'Meta _fbc cookie' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  fbc?: string;

  @ApiProperty({ required: false, description: 'GA4 client id from the _ga cookie' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  ga_client_id?: string;

  @ApiProperty({ required: false, description: 'Hashed server-side before it is sent to Meta' })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiProperty({ required: false, description: 'Hashed server-side before it is sent to Meta' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;

  @ApiProperty({ required: false, description: 'Major currency units', example: 5 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  value?: number;

  @ApiProperty({ required: false, example: 'EUR' })
  @IsOptional()
  @IsString()
  @Length(3, 3)
  currency?: string;

  @ApiProperty({ required: false, description: 'Flat key/value event properties' })
  @IsOptional()
  @IsObject()
  properties?: Record<string, unknown>;
}
