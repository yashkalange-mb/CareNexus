import { joiResolver } from '@hookform/resolvers/joi';
import Joi from 'joi';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { FormError } from '@/components/feedback/form-error';
import { FormField } from '@/components/forms/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { emailField } from '@/lib/validation';
import { errorMessage } from '@/services/api-error';
import { authService } from '@/services/auth.service';
import { AuthLayout } from './auth-layout';

interface VerifyForm {
  email: string;
  code: string;
}
const schema = Joi.object<VerifyForm>({
  email: emailField,
  code: Joi.string()
    .pattern(/^\d{6}$/)
    .required()
    .messages({ 'string.pattern.base': 'Enter the 6-digit code', 'string.empty': 'Enter the 6-digit code' }),
});

export function VerifyEmailPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const initialEmail = (location.state as { email?: string } | null)?.email ?? '';
  const [serverError, setServerError] = useState<string>();
  const [resending, setResending] = useState(false);
  const { register, handleSubmit, formState, getValues, trigger } = useForm<VerifyForm>({
    resolver: joiResolver(schema),
    defaultValues: { email: initialEmail, code: '' },
  });

  const onSubmit = handleSubmit(async ({ email, code }) => {
    setServerError(undefined);
    try {
      await authService.verifyEmail(email.trim(), code);
      toast.success('Email verified. You can now sign in.');
      navigate('/login', { replace: true });
    } catch (e) {
      setServerError(errorMessage(e));
    }
  });

  const resend = async () => {
    if (!(await trigger('email'))) return;
    setResending(true);
    try {
      const res = await authService.resendVerification(getValues('email').trim());
      toast.info(res.message);
    } catch (e) {
      setServerError(errorMessage(e));
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthLayout
      title="Verify your email"
      description="Enter the 6-digit code we emailed you. Codes expire after 10 minutes."
      footer={
        <Link className="text-primary underline-offset-4 hover:underline" to="/login">
          Back to sign in
        </Link>
      }
    >
      <form onSubmit={onSubmit} noValidate className="grid gap-4">
        <FormError message={serverError} />
        <FormField label="Email" error={formState.errors.email?.message} required>
          {(a) => <Input type="email" autoComplete="email" {...a} {...register('email')} />}
        </FormField>
        <FormField label="Verification code" error={formState.errors.code?.message} required>
          {(a) => (
            <Input
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              className="font-mono tracking-[0.4em]"
              {...a}
              {...register('code')}
            />
          )}
        </FormField>
        <Button type="submit" disabled={formState.isSubmitting}>
          {formState.isSubmitting ? 'Verifying…' : 'Verify email'}
        </Button>
        <Button type="button" variant="ghost" onClick={resend} disabled={resending}>
          {resending ? 'Sending…' : 'Send a new code'}
        </Button>
      </form>
    </AuthLayout>
  );
}
