import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { DataSource } from 'typeorm';
import { correlationIdMiddleware } from './common/http/correlation-id.middleware';
import { AppConfigService } from './config/app-config.service';
import { createSessionMiddleware } from './identity/session/session.middleware';

export const API_PREFIX = 'api/v1';
const DOCS_PATH = 'api/docs';

/**
 * Applies HTTP-level configuration shared by `main.ts` and the API integration tests, so tests exercise exactly the
 * middleware stack that runs in production.
 */
export function configureApp(app: NestExpressApplication): void {
  const config = app.get(AppConfigService);
  app.useLogger(app.get(Logger));
  app.flushLogs();

  app.use(correlationIdMiddleware);
  if (config.get('TRUST_PROXY')) app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.setGlobalPrefix(API_PREFIX);
  app.useBodyParser('json', { limit: config.get('BODY_LIMIT'), strict: true });
  app.useBodyParser('urlencoded', { limit: '10kb', extended: false });

  const strictHelmet = helmet({
    contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
    crossOriginResourcePolicy: { policy: 'same-site' },
    hsts: config.isProduction,
  });
  const docsHelmet = helmet({ hsts: config.isProduction });
  app.use((req: { path: string }, res: unknown, next: () => void) =>
    (req.path.startsWith(`/${DOCS_PATH}`) ? docsHelmet : strictHelmet)(req as never, res as never, next),
  );

  app.enableCors({ origin: config.get('FRONTEND_URL'), credentials: true });
  app.use(cookieParser());
  app.use(createSessionMiddleware(config, app.get(DataSource)));

  if (config.get('SWAGGER_ENABLED')) {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('CareNexus API')
        .setDescription('Connected Patients. Coordinated Care. — session-cookie authenticated REST API.')
        .setVersion('v1')
        .addCookieAuth(config.get('SESSION_COOKIE_NAME'))
        .addApiKey({ type: 'apiKey', in: 'header', name: 'X-CSRF-Token' }, 'csrf')
        .build(),
    );
    SwaggerModule.setup(DOCS_PATH, app, document, { jsonDocumentUrl: `${DOCS_PATH}/openapi.json` });
  }
  app.enableShutdownHooks();
}
