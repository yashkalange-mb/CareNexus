import { joiResolver } from '@hookform/resolvers/joi';
import Joi from 'joi';
import { MailCheck } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { FormError } from '@/components/feedback/form-error';
import { FormField } from '@/components/forms/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { emailField } from '@/lib/validation';
import { errorMessage } from '@/services/api-error';
import { authService } from '@/services/auth.service';
import { AuthLayout, AuthLink, AuthStatusIcon } from './auth-layout';

const schema = Joi.object<{ email: string }>({ email: emailField });

export function ForgotPasswordPage() {
  const [sent, setSent] = useState<string>();
  const [serverError, setServerError] = useState<string>();
  const { register, handleSubmit, formState } = useForm<{ email: string }>({
    resolver: joiResolver(schema),
    defaultValues: { email: '' },
  });

  const onSubmit = handleSubmit(async ({ email }) => {
    setServerError(undefined);
    try {
      // The response is identical whether or not the account exists (no enumeration).
      setSent((await authService.forgotPassword(email.trim())).message);
    } catch (e) {
      setServerError(errorMessage(e));
    }
  });

  if (sent) {
    return (
      <AuthLayout
        icon={
          <AuthStatusIcon tone="success">
            <MailCheck />
          </AuthStatusIcon>
        }
        title="Check your email"
        description={sent}
        footer={<AuthLink to="/login">Back to sign in</AuthLink>}
      >
        <p className="text-sm text-muted-foreground" role="status">
          The link works once and expires after 30 minutes. If nothing arrives, check your spam folder or request
          another link.
        </p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Reset your password"
      description="Enter your account email and we'll send a single-use link that expires after 30 minutes."
      footer={<AuthLink to="/login">Back to sign in</AuthLink>}
    >
      <form onSubmit={onSubmit} noValidate className="grid gap-5">
        <FormError message={serverError} />
        <FormField label="Email" error={formState.errors.email?.message} required>
          {(a) => <Input type="email" autoComplete="email" autoFocus {...a} {...register('email')} />}
        </FormField>
        <Button type="submit" size="lg" loading={formState.isSubmitting}>
          Send reset link
        </Button>
      </form>
    </AuthLayout>
  );
}
