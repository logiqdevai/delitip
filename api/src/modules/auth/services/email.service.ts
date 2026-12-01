import { Injectable, UnauthorizedException, ConflictException, BadRequestException, HttpException, Logger } from '@nestjs/common';
import { RegisterEmailDto } from '../dto/register-email.dto';
import { LoginEmailDto } from '../dto/login-email.dto';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import * as bcrypt from 'bcrypt';
import { CreateJwtService } from '@/shared/utils/jwt/jwt.service';
import { AuthRoles } from '../interfaces/auth.interface';
import { WaitlistDto } from '../dto/waitlist.dto';
import { ResendMailService } from '@/integrations/notifications/resend/services/mail.service';
import { EmailConfig } from '@/shared/constants/email';

const MAX_UTM_PARAMS = 20;
const MAX_UTM_VALUE_LENGTH = 200;

// The attribution comes from an untrusted client: keep only utm_* keys with
// short string values so nothing else can be written onto the account.
export const sanitizeUtmParams = (
    params?: Record<string, unknown>,
): Record<string, string> | undefined => {
    if (!params) return undefined;
    const clean: Record<string, string> = {};
    for (const [key, value] of Object.entries(params)) {
        if (Object.keys(clean).length >= MAX_UTM_PARAMS) break;
        if (!/^utm_[a-z0-9_]{1,40}$/.test(key) || typeof value !== 'string' || !value) continue;
        clean[key] = value.slice(0, MAX_UTM_VALUE_LENGTH);
    }
    return Object.keys(clean).length ? clean : undefined;
};

@Injectable()
export class EmailAuthService {
    private readonly logger = new Logger(EmailAuthService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly jwtService: CreateJwtService,
        private readonly mailService: ResendMailService,
    ) { }

    /**
     * Expected errors (HttpException) keep their client-safe message.
     * Anything else (Prisma, network, ...) is logged server-side only and
     * replaced with a friendly generic message so internals never reach the client.
     */
    private toClientError(error: unknown, fallback: string): HttpException {
        if (error instanceof HttpException) {
            return new BadRequestException(error.message);
        }
        this.logger.error(error instanceof Error ? error.stack ?? error.message : String(error));
        return new BadRequestException(fallback);
    }

    async registerWithEmail(dto: RegisterEmailDto) {

        try {
            const existingUser = await this.prisma.user.findUnique({
                where: {
                    email: dto.email,
                },
            });

            // A row with no password yet (e.g. an Employee created by a Store owner,
            // or a waitlist signup) is a passive shell, not a claimed account — let
            // this request claim it instead of rejecting it as a duplicate.
            if (existingUser && existingUser.password) {
                throw new ConflictException('User with this email already exists');
            }

            const phone = dto.phone?.trim() || undefined;
            if (phone) {
                const phoneOwner = await this.prisma.user.findUnique({ where: { phone } });
                if (phoneOwner && phoneOwner.id !== existingUser?.id) {
                    throw new ConflictException('This phone number is already in use');
                }
            }
            const profileData = {
                ...(dto.first_name?.trim() ? { first_name: dto.first_name.trim() } : {}),
                ...(dto.last_name?.trim() ? { last_name: dto.last_name.trim() } : {}),
                ...(phone ? { phone } : {}),
            };

            const hashedPassword = await bcrypt.hash(dto.password, 10);
            const signupAttribution = sanitizeUtmParams(dto.attribution);
            const attributionData = signupAttribution ? { signup_attribution: signupAttribution } : {};

            const user = existingUser
                ? await this.prisma.user.update({
                    where: { id: existingUser.id },
                    data: { password: hashedPassword, registered_at: new Date(), ...profileData, ...attributionData },
                })
                : await this.prisma.user.create({
                    data: {
                        email: dto.email,
                        password: hashedPassword,
                        role: AuthRoles.USER,
                        registered_at: new Date(),
                        ...profileData,
                        ...attributionData,
                    },
                });

            const token = await this.jwtService.signToken({
                id: user.id,
                role: user.role,
            });

            const expires_in = this.jwtService.getExpirationTime(token);

            delete user.password;

            return { access_token: token, expires_in: expires_in, user: user };
        } catch (error) {
            throw this.toClientError(error, 'We could not create your account right now. Please try again in a few minutes.');
        }
    }

    async loginWithEmail(dto: LoginEmailDto) {

        try {
            const user = await this.prisma.user.findUnique({
                where: {
                    email: dto.email,
                },
            });

            if (!user) {
                throw new UnauthorizedException('Invalid credentials');
            }

            const password_match = await bcrypt.compare(dto.password, user.password);

            if (!password_match) {
                throw new UnauthorizedException('Invalid credentials');
            }

            const token = await this.jwtService.signToken({
                id: user.id,
                role: user.role,
            });

            const expires_in = this.jwtService.getExpirationTime(token);

            delete user.password;

            return { access_token: token, expires_in: expires_in, user: user };
        } catch (error) {
            throw this.toClientError(error, 'We could not sign you in right now. Please try again in a few minutes.');
        }

    }

    async waitlist(dto: WaitlistDto) {

        try {
            const existingUser = await this.prisma.user.findUnique({
                where: {
                    email: dto.email,
                },
            });

            if (existingUser) {
                return { message: 'You are already in the waitlist', code: 'WAITLIST_ALREADY_EXISTS' };
            }

            const user = await this.prisma.user.create({
                data: {
                    email: dto.email,
                    password: '',
                    role: AuthRoles.USER,
                },
            });

            await this.mailService.sendEmail({
                to: dto.email,
                from: EmailConfig.email_addresses.alert,
                subject: EmailConfig.templates.waitlist.subject,
                template_id: EmailConfig.templates.waitlist.template_id,
            });


            return { message: 'You have been successfully added to the waitlist', code: 'WAITLIST_SUCCESS' };

        } catch (error) {
            throw this.toClientError(error, 'We could not add you to the waitlist right now. Please try again in a few minutes.');
        }
    }

}
