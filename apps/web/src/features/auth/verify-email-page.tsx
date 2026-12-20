import { joiResolver } from '@hookform/resolvers/joi';
import Joi from 'joi';
import { MailCheck } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useLocation, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { FormError } from '@/components/feedback/form-error';
import { CodeInput } from '@/components/forms/code-input';
import { FormField } from '@/components/forms/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { emailField } from '@/lib/validation';
import { errorMessage } from '@/services/api-error';
import { authService } from '@/services/auth.service';
import { AuthLayout, AuthLink, AuthStatusIcon } from './auth-layout';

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
  const { register, control, handleSubmit, formState, getValues, trigger } = useForm<VerifyForm>({
    resolver: joiResolver(schema),
    defaultValues: { email: initialEmail, code: '' },
  });

  const onSubmit = handleSubmit(async ({ email, code }) => {
    setServerError(undefined);
    try {
      await authService.verifyEmail(email.trim(), code);
      toast.success('Email verified', { description: 'You can now sign in.' });
      navigate('/login', { replace: true });
    } catch (e) {
      setServerError(errorMessage(e));
    }
  });

  const resend = async () => {
    if (!(await trigger('email'))) return;
    setResending(true);
    setServerError(undefined);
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
      icon={
        <AuthStatusIcon tone="info">
          <MailCheck />
        </AuthStatusIcon>
      }
      title="Verify your email"
      description={
        initialEmail ? (
          <>
            We sent a 6-digit code to <span className="font-medium text-foreground">{initialEmail}</span>. It expires
            after 10 minutes.
          </>
        ) : (
          'Enter the 6-digit code we emailed you. Codes expire after 10 minutes.'
        )
      }
      footer={<AuthLink to="/login">Back to sign in</AuthLink>}
    >
      <form onSubmit={onSubmit} noValidate className="grid gap-5">
        <FormError message={serverError} />
        <FormField label="Email" error={formState.errors.email?.message} required className={initialEmail ? 'sr-only' : undefined}>
          {(a) => <Input type="email" autoComplete="email" {...a} {...register('email')} />}
        </FormField>
        <FormField
          label="Verification code"
          error={formState.errors.code?.message}
          description="You can paste the whole code."
          required
        >
          {(a) => (
            <Controller
              control={control}
              name="code"
              render={({ field }) => (
                <CodeInput
                  {...a}
                  ref={field.ref}
                  name={field.name}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  autoFocus={Boolean(initialEmail)}
                />
              )}
            />
          )}
        </FormField>
        <Button type="submit" size="lg" loading={formState.isSubmitting}>
          Verify email
        </Button>
        <p className="text-center text-sm text-muted-foreground">
          Didn't get it?{' '}
          <Button type="button" variant="link" onClick={resend} disabled={resending} className="h-auto font-medium">
            {resending ? 'Sending…' : 'Send a new code'}
          </Button>
        </p>
      </form>
    </AuthLayout>
  );
}
