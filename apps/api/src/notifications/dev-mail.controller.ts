import { Controller, Get, Inject, NotFoundException } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Public } from '../common/http/public.decorator';
import { AppConfigService } from '../config/app-config.service';
import { EMAIL_PROVIDER, EmailProvider } from './providers/email-provider';
import { PreviewEmailProvider } from './providers/preview-email.provider';

/**
 * DEVELOPMENT ONLY mailbox for the preview email provider. Responds 404 unless NODE_ENV=development and
 * EMAIL_PROVIDER=preview (both of which are impossible in production because configuration validation rejects them).
 */
@ApiExcludeController()
@Public()
@Controller('dev/mail')
export class DevMailController {
  constructor(
    private readonly config: AppConfigService,
    @Inject(EMAIL_PROVIDER) private readonly provider: EmailProvider,
  ) {}

  @Get()
  list() {
    if (this.config.get('NODE_ENV') !== 'development' || !(this.provider instanceof PreviewEmailProvider)) {
      throw new NotFoundException();
    }
    return { warning: 'Development-only mail preview. Never enabled in production.', messages: this.provider.list() };
  }
}
