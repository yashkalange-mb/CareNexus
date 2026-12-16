import Joi from 'joi';
import { AppException } from '../http/app-exception';
import { JoiValidationPipe } from './joi-validation.pipe';
import { email, password } from './common.schemas';

describe('JoiValidationPipe', () => {
  const pipe = new JoiValidationPipe(Joi.object({ email: email.required(), password: password.required() }));

  it('returns the converted value', () => {
    expect(pipe.transform({ email: '  Alice@Example.TEST ', password: 'correct horse 42' })).toEqual({
      email: 'alice@example.test',
      password: 'correct horse 42',
    });
  });

  it('rejects unknown properties without echoing values', () => {
    try {
      pipe.transform({ email: 'a@b.test', password: 'correct horse 42', role: 'ADMIN' });
      fail('expected rejection');
    } catch (e) {
      expect(e).toBeInstanceOf(AppException);
      const body = (e as AppException).getResponse() as { details: Array<{ path: string; issue: string }> };
      expect(body.details).toEqual([{ path: 'role', issue: 'object.unknown' }]);
      expect(JSON.stringify(body)).not.toContain('ADMIN');
    }
  });

  it('rejects over-long passwords', () => {
    expect(() => pipe.transform({ email: 'a@b.test', password: 'a1'.repeat(65) })).toThrow(AppException);
  });
});
