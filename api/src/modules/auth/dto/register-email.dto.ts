// src/modules/auth/dto/register-email.dto.ts

import { IsEmail, IsObject, IsOptional, IsString, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RegisterEmailDto {
    @ApiProperty({
        description: 'User email address',
        example: 'user@example.com',
        format: 'email'
    })
    @IsEmail()
    email: string;

    @ApiProperty({
        description: 'User password (minimum 6 characters)',
        example: 'password123',
        minLength: 6
    })
    @IsString()
    @MinLength(6)
    password: string;

    @ApiProperty({
        required: false,
        description: 'utm_* query parameters from the landing URL, saved on the new account',
        example: { utm_source: 'facebook', utm_campaign: 'spring' },
    })
    @IsOptional()
    @IsObject()
    attribution?: Record<string, unknown>;
}
