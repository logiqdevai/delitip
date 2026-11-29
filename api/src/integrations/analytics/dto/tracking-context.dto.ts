import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

// What the browser can tell us about itself. ip and user agent are NOT here:
// the server reads those from the request so they cannot be spoofed.
export class TrackingContextDto {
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

  @ApiProperty({ required: false, description: 'PostHog distinct id of the visitor' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  posthog_distinct_id?: string;

  @ApiProperty({ required: false, description: 'Page the checkout started on' })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  source_url?: string;
}
