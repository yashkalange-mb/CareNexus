import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiAcceptedResponse, ApiOkResponse, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { SkipThrottle, ThrottlerGuard } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import type { Actor } from '../authorization/roles';
import { CurrentActor } from '../common/http/current-actor.decorator';
import { Public } from '../common/http/public.decorator';
import { ApiJoiBody } from '../common/validation/api-joi-body.decorator';
import { joi } from '../common/validation/joi-validation.pipe';
import {
  ChangePasswordInput,
  changePasswordSchema,
  EmailOnlyInput,
  emailOnlySchema,
  LoginInput,
  loginSchema,
  RegisterInput,
  registerSchema,
  ResetPasswordInput,
  resetPasswordSchema,
  VerifyEmailInput,
  verifyEmailSchema,
} from './auth.schemas';
import { AuthService } from './auth.service';
import { CsrfService } from './session/csrf.service';
import { CurrentUserView, UsersService } from './users.service';

@ApiTags('auth')
@UseGuards(ThrottlerGuard)
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly users: UsersService,
    private readonly csrf: CsrfService,
  ) {}

  // Session plumbing called on every page load: not rate limited (only credential/secret endpoints are).
  @SkipThrottle()
  @Public()
  @Get('csrf')
  @ApiOkResponse({ schema: { example: { csrfToken: '…' } } })
  csrfToken(@Req() req: Request, @Res({ passthrough: true }) res: Response): { csrfToken: string } {
    return { csrfToken: this.csrf.issue(req, res) };
  }

  @Public()
  @Post('register')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiJoiBody(registerSchema)
  @ApiAcceptedResponse({ description: 'Generic response; never reveals whether the email is registered.' })
  register(@Body(joi(registerSchema)) body: RegisterInput) {
    return this.auth.register(body);
  }

  @Public()
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @ApiJoiBody(verifyEmailSchema)
  verifyEmail(@Body(joi(verifyEmailSchema)) body: VerifyEmailInput) {
    return this.auth.verifyEmail(body);
  }

  @Public()
  @Post('resend-verification')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiJoiBody(emailOnlySchema)
  resendVerification(@Body(joi(emailOnlySchema)) body: EmailOnlyInput) {
    return this.auth.resendVerification(body.email);
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiJoiBody(loginSchema)
  @ApiUnauthorizedResponse({
    description: 'INVALID_CREDENTIALS — identical for unknown, wrong, locked, pending or disabled.',
  })
  login(@Body(joi(loginSchema)) body: LoginInput, @Req() req: Request): Promise<CurrentUserView> {
    return this.auth.login(body, req);
  }

  @SkipThrottle()
  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.logout(req, res);
  }

  @SkipThrottle()
  @Get('me')
  async me(@CurrentActor() actor: Actor): Promise<CurrentUserView> {
    return (await this.users.currentUserView(actor.userId))!;
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiJoiBody(emailOnlySchema)
  forgotPassword(@Body(joi(emailOnlySchema)) body: EmailOnlyInput) {
    return this.auth.forgotPassword(body.email);
  }

  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiJoiBody(resetPasswordSchema)
  resetPassword(@Body(joi(resetPasswordSchema)) body: ResetPasswordInput) {
    return this.auth.resetPassword(body);
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @ApiJoiBody(changePasswordSchema)
  changePassword(
    @CurrentActor() actor: Actor,
    @Body(joi(changePasswordSchema)) body: ChangePasswordInput,
    @Req() req: Request,
  ) {
    return this.auth.changePassword(actor.userId, body, req);
  }
}
