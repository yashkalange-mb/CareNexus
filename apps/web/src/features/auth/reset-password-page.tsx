import { joiResolver } from '@hookform/resolvers/joi';
import Joi from 'joi';
import { LinkIcon } from 'lucide-react';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { FormError } from '@/components/feedback/form-error';
import { FormField } from '@/components/forms/form-field';
import { PasswordInput } from '@/components/forms/password-input';
import { PasswordRequirements } from '@/components/forms/password-requirements';
import { Button } from '@/components/ui/button';
import { confirmPasswordField, newPasswordField } from '@/lib/validation';
import { errorMessage } from '@/services/api-error';
import { authService } from '@/services/auth.service';
import { AuthLayout, AuthLink, AuthStatusIcon } from './auth-layout';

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
  const { register, control, handleSubmit, formState } = useForm<ResetForm>({
    resolver: joiResolver(schema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  });
  const password = useWatch({ control, name: 'newPassword' });

  const onSubmit = handleSubmit(async ({ newPassword }) => {
    if (!token) return;
    setServerError(undefined);
    try {
      await authService.resetPassword(token, newPassword);
      window.history.replaceState(null, '', window.location.pathname);
      toast.success('Password updated', { description: 'Sign in with your new password.' });
      navigate('/login', { replace: true });
    } catch (e) {
      setServerError(errorMessage(e));
    }
  });

  if (!token) {
    return (
      <AuthLayout
        icon={
          <AuthStatusIcon tone="warning">
            <LinkIcon />
          </AuthStatusIcon>
        }
        title="This reset link is incomplete"
        description="The link may have been cut off when it was copied, or it has already been used. Request a new link to continue."
        footer={<AuthLink to="/login">Back to sign in</AuthLink>}
      >
        <Button asChild size="lg" className="w-full">
          <Link to="/forgot-password">Request a new link</Link>
        </Button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Choose a new password"
      description="Signing in with the new password ends your other sessions."
      footer={<AuthLink to="/forgot-password">Request a new link</AuthLink>}
    >
      <form onSubmit={onSubmit} noValidate className="grid gap-5">
        <FormError message={serverError} />
        <FormField
          label="New password"
          error={formState.errors.newPassword?.message}
          description={<PasswordRequirements value={password} />}
          required
        >
          {(a) => <PasswordInput autoComplete="new-password" autoFocus {...a} {...register('newPassword')} />}
        </FormField>
        <FormField label="Confirm new password" error={formState.errors.confirmPassword?.message} required>
          {(a) => <PasswordInput autoComplete="new-password" {...a} {...register('confirmPassword')} />}
        </FormField>
        <Button type="submit" size="lg" loading={formState.isSubmitting}>
          Update password
        </Button>
      </form>
    </AuthLayout>
  );
}
