import { applyDecorators } from '@nestjs/common';
import { ApiBody, ApiQuery } from '@nestjs/swagger';
import type { ObjectSchema, Schema } from 'joi';
import j2s from 'joi-to-swagger';

/** Documents a Joi-validated request body in OpenAPI (Swagger's DTO introspection needs class-validator, which is excluded). */
export const ApiJoiBody = (schema: Schema) => ApiBody({ schema: j2s(schema).swagger });

/** Documents each key of a Joi object schema as a query parameter. */
export function ApiJoiQuery(schema: ObjectSchema): MethodDecorator {
  const { swagger } = j2s(schema) as { swagger: { properties?: Record<string, object>; required?: string[] } };
  return applyDecorators(
    ...Object.entries(swagger.properties ?? {}).map(([name, s]) =>
      ApiQuery({ name, required: swagger.required?.includes(name) ?? false, schema: s }),
    ),
  );
}
