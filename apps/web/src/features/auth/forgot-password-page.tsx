import { joiResolver } from '@hookform/resolvers/joi';
import Joi from 'joi';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { FormError } from '@/components/feedback/form-error';
import { FormField } from '@/components/forms/form-field';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { emailField } from '@/lib/validation';
import { errorMessage } from '@/services/api-error';
import { authService } from '@/services/auth.service';
import { AuthLayout } from './auth-layout';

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
      setSent((await authService.forgotPassword(email.trim())).message);
    } catch (e) {
      setServerError(errorMessage(e));
    }
  });

  return (
    <AuthLayout
      title="Reset your password"
      description="We'll email a single-use link that expires after 30 minutes."
      footer={
        <Link className="text-primary underline-offset-4 hover:underline" to="/login">
          Back to sign in
        </Link>
      }
    >
      {sent ? (
        <Alert role="status">
          <AlertDescription>{sent}</AlertDescription>
        </Alert>
      ) : (
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          <FormError message={serverError} />
          <FormField label="Email" error={formState.errors.email?.message} required>
            {(a) => <Input type="email" autoComplete="email" {...a} {...register('email')} />}
          </FormField>
          <Button type="submit" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? 'Sending…' : 'Send reset link'}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
