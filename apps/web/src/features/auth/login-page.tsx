import { joiResolver } from '@hookform/resolvers/joi';
import Joi from 'joi';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router';
import { useAuth } from '@/app/providers/auth-context';
import { FormError } from '@/components/feedback/form-error';
import { FormField } from '@/components/forms/form-field';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { emailField } from '@/lib/validation';
import { errorMessage } from '@/services/api-error';
import { AuthLayout } from './auth-layout';

interface LoginForm {
  email: string;
  password: string;
}
const schema = Joi.object<LoginForm>({
  email: emailField,
  password: Joi.string().required().messages({ 'string.empty': 'Enter your password' }),
});

export function LoginPage() {
  const { login, sessionExpired } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [serverError, setServerError] = useState<string>();
  const { register, handleSubmit, formState } = useForm<LoginForm>({
    resolver: joiResolver(schema),
    defaultValues: { email: '', password: '' },
  });
  const from = (location.state as { from?: string } | null)?.from;

  const onSubmit = handleSubmit(async ({ email, password }) => {
    setServerError(undefined);
    try {
      await login(email.trim(), password);
      navigate(from && from !== '/login' ? from : '/', { replace: true });
    } catch (e) {
      setServerError(errorMessage(e));
    }
  });

  return (
    <AuthLayout
      title="Sign in"
      description="Use the email address registered with your care organization."
      footer={
        <>
          New to CareNexus?{' '}
          <Link className="font-medium text-primary underline-offset-4 hover:underline" to="/register">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="grid gap-4">
        {sessionExpired && (
          <Alert>
            <AlertDescription>Your session has ended. Please sign in again.</AlertDescription>
          </Alert>
        )}
        <FormError message={serverError} />
        <FormField label="Email" error={formState.errors.email?.message} required>
          {(a) => <Input type="email" autoComplete="email" {...a} {...register('email')} />}
        </FormField>
        <FormField label="Password" error={formState.errors.password?.message} required>
          {(a) => <Input type="password" autoComplete="current-password" {...a} {...register('password')} />}
        </FormField>
        <Button type="submit" disabled={formState.isSubmitting}>
          {formState.isSubmitting ? 'Signing in…' : 'Sign in'}
        </Button>
        <div className="flex justify-between text-sm">
          <Link className="text-primary underline-offset-4 hover:underline" to="/forgot-password">
            Forgot password?
          </Link>
          <Link className="text-primary underline-offset-4 hover:underline" to="/verify-email">
            Verify email
          </Link>
        </div>
      </form>
    </AuthLayout>
  );
}
