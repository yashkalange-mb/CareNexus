import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import { AdminModule } from './admin/admin.module';
import { AuditModule } from './audit/audit.module';
import { AuthorizationModule } from './authorization/authorization.module';
import { DomainEventsModule } from './common/events/domain-events';
import { AllExceptionsFilter } from './common/http/all-exceptions.filter';
import { buildLoggerParams } from './common/logging/logger.config';
import { AppConfigModule } from './config/config.module';
import { AppConfigService } from './config/app-config.service';
import { CarePlansModule } from './care-plans/care-plans.module';
import { CareTeamModule } from './care-team/care-team.module';
import { ConsentModule } from './consent/consent.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './health/health.module';
import { IdentityModule } from './identity/identity.module';
import { CsrfGuard } from './identity/session/csrf.guard';
import { SessionAuthGuard } from './identity/session/session-auth.guard';
import { MedplumModule } from './medplum/medplum.module';
import { NotificationsModule } from './notifications/notifications.module';
import { OnboardingModule } from './onboarding/onboarding.module';
import { OutboxModule } from './outbox/outbox.module';
import { OrganizationsModule } from './organizations/organizations.module';
import { PatientsModule } from './patients/patients.module';
import { StaffInvitationsModule } from './staff-invitations/staff-invitations.module';

@Module({
  imports: [
    AppConfigModule,
    LoggerModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) =>
        buildLoggerParams({ LOG_LEVEL: config.get('LOG_LEVEL'), NODE_ENV: config.get('NODE_ENV') }),
    }),
    ThrottlerModule.forRootAsync({
      inject: [AppConfigService],
      // In-memory, per-instance limits. A shared store is required for multi-instance deployments.
      useFactory: (config: AppConfigService) => [{ ttl: 60_000, limit: config.get('RATE_LIMIT_AUTH_PER_MINUTE') }],
    }),
    DatabaseModule,
    DomainEventsModule,
    AuditModule,
    AuthorizationModule,
    NotificationsModule,
    OutboxModule,
    MedplumModule,
    OrganizationsModule,
    IdentityModule,
    PatientsModule,
    CareTeamModule,
    CarePlansModule,
    ConsentModule,
    OnboardingModule,
    StaffInvitationsModule,
    AdminModule,
    DashboardModule,
    HealthModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    // Order matters: authenticate first (401), then require CSRF on state-changing requests (403).
    { provide: APP_GUARD, useClass: SessionAuthGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
  ],
})
export class AppModule {}
