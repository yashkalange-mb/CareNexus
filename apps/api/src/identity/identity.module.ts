import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrganizationMembership } from '../organizations/entities/organization-membership.entity';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PasswordHasher } from './crypto/password-hasher.service';
import { SecretTokenService } from './crypto/secret-token.service';
import { EmailVerificationChallenge } from './entities/email-verification-challenge.entity';
import { PasswordResetToken } from './entities/password-reset-token.entity';
import { User } from './entities/user.entity';
import { CsrfService } from './session/csrf.service';
import { SessionService } from './session/session.service';
import { UsersService } from './users.service';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([User, OrganizationMembership, EmailVerificationChallenge, PasswordResetToken])],
  controllers: [AuthController],
  providers: [AuthService, UsersService, PasswordHasher, SecretTokenService, SessionService, CsrfService],
  exports: [UsersService, PasswordHasher, SecretTokenService, SessionService, CsrfService, AuthService],
})
export class IdentityModule {}
