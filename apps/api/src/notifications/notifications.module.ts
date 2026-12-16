import { Global, Module } from '@nestjs/common';
import { AppConfigService } from '../config/app-config.service';
import { DevMailController } from './dev-mail.controller';
import { EmailService } from './email.service';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { EMAIL_PROVIDER, EmailProvider } from './providers/email-provider';
import { PreviewEmailProvider } from './providers/preview-email.provider';
import { ResendEmailProvider } from './providers/resend-email.provider';
import { SmtpEmailProvider } from './providers/smtp-email.provider';

export function createEmailProvider(config: AppConfigService): EmailProvider {
  if (config.get('EMAIL_PROVIDER') === 'preview') {
    if (config.isProduction) throw new Error('The preview email provider cannot be used in production');
    return new PreviewEmailProvider();
  }
  if (config.get('EMAIL_PROVIDER') === 'resend') {
    return new ResendEmailProvider({
      apiKey: config.get('RESEND_API_KEY') as string,
      from: config.get('EMAIL_FROM'),
    });
  }
  return new SmtpEmailProvider({
    host: config.get('SMTP_HOST') as string,
    port: config.get('SMTP_PORT'),
    secure: config.get('SMTP_SECURE'),
    user: config.get('SMTP_USER') || undefined,
    password: config.get('SMTP_PASSWORD') || undefined,
    from: config.get('EMAIL_FROM'),
  });
}

@Global()
@Module({
  controllers: [DevMailController, NotificationsController],
  providers: [
    { provide: EMAIL_PROVIDER, inject: [AppConfigService], useFactory: createEmailProvider },
    EmailService,
    NotificationsService,
  ],
  exports: [EmailService, NotificationsService, EMAIL_PROVIDER],
})
export class NotificationsModule {}
