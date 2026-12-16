import { HttpStatus, PipeTransform } from '@nestjs/common';
import type { ObjectSchema, Schema } from 'joi';
import { AppException } from '../http/app-exception';
import { ErrorCode } from '../http/error-codes';

/**
 * Validates one request part (body, query or a param) against a Joi schema and returns the converted value.
 * Unknown keys are rejected unless the schema explicitly allows them; error details never include submitted values.
 */
export class JoiValidationPipe<T = unknown> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: Schema<T> | ObjectSchema<T>) {}

  transform(value: unknown): T {
    const { error, value: validated } = this.schema.validate(value, {
      abortEarly: false,
      allowUnknown: false,
      stripUnknown: false,
      convert: true,
      errors: { render: false },
    });
    if (error) {
      const details = error.details.map((d) => ({ path: d.path.join('.') || '(root)', issue: d.type }));
      throw new AppException(HttpStatus.BAD_REQUEST, ErrorCode.VALIDATION_FAILED, 'Request validation failed', details);
    }
    return validated as T;
  }
}

/** Shorthand for `new JoiValidationPipe(schema)`. */
export const joi = <T>(schema: Schema<T>) => new JoiValidationPipe<T>(schema);
