// src/modules/auth/dto/register-email.dto.ts

import { IsEmail, IsObject, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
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

    @ApiProperty({ required: false, example: 'Maria' })
    @IsOptional()
    @IsString()
    @MaxLength(100)
    first_name?: string;

    @ApiProperty({ required: false, example: 'Papadopoulou' })
    @IsOptional()
    @IsString()
    @MaxLength(100)
    last_name?: string;

    @ApiProperty({ example: '+306912345678' })
    @IsString()
    @Matches(/^\+?[0-9\s\-()]{6,20}$/, { message: 'phone must be a valid phone number' })
    phone: string;

    @ApiProperty({
        required: false,
        description: 'utm_* query parameters from the landing URL, saved on the new account',
        example: { utm_source: 'facebook', utm_campaign: 'spring' },
    })
    @IsOptional()
    @IsObject()
    attribution?: Record<string, unknown>;
}
