import { joiResolver } from '@hookform/resolvers/joi';
import Joi from 'joi';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { FormError } from '@/components/feedback/form-error';
import { FormField } from '@/components/forms/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { confirmPasswordField, newPasswordField } from '@/lib/validation';
import { errorMessage } from '@/services/api-error';
import { authService } from '@/services/auth.service';
import { AuthLayout } from './auth-layout';

interface ResetForm {
  newPassword: string;
  confirmPassword: string;
}
const schema = Joi.object<ResetForm>({
  newPassword: newPasswordField,
  confirmPassword: confirmPasswordField('newPassword'),
});

/** The token arrives in the URL fragment (never sent to servers); it is read once and kept in memory. */
function readToken(): string | null {
  const match = window.location.hash.match(/token=([A-Za-z0-9_-]+)/);
  return match?.[1] ?? null;
}

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const [token] = useState(readToken);
  const [serverError, setServerError] = useState<string>();
  const { register, handleSubmit, formState } = useForm<ResetForm>({
    resolver: joiResolver(schema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  });

  const onSubmit = handleSubmit(async ({ newPassword }) => {
    if (!token) return;
    setServerError(undefined);
    try {
      await authService.resetPassword(token, newPassword);
      window.history.replaceState(null, '', window.location.pathname);
      toast.success('Password updated. Sign in with your new password.');
      navigate('/login', { replace: true });
    } catch (e) {
      setServerError(errorMessage(e));
    }
  });

  return (
    <AuthLayout
      title="Choose a new password"
      footer={
        <Link className="text-primary underline-offset-4 hover:underline" to="/forgot-password">
          Request a new link
        </Link>
      }
    >
      {!token ? (
        <FormError message="This reset link is incomplete. Request a new link." />
      ) : (
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          <FormError message={serverError} />
          <FormField
            label="New password"
            error={formState.errors.newPassword?.message}
            description="At least 12 characters, including a letter and a digit."
            required
          >
            {(a) => <Input type="password" autoComplete="new-password" {...a} {...register('newPassword')} />}
          </FormField>
          <FormField label="Confirm new password" error={formState.errors.confirmPassword?.message} required>
            {(a) => <Input type="password" autoComplete="new-password" {...a} {...register('confirmPassword')} />}
          </FormField>
          <Button type="submit" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? 'Saving…' : 'Update password'}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
