import { joiResolver } from '@hookform/resolvers/joi';
import Joi from 'joi';
import { Clock } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router';
import { useAuth } from '@/app/providers/auth-context';
import { FormError } from '@/components/feedback/form-error';
import { FormField } from '@/components/forms/form-field';
import { PasswordInput } from '@/components/forms/password-input';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { emailField } from '@/lib/validation';
import { errorMessage } from '@/services/api-error';
import { AuthLayout, AuthLink } from './auth-layout';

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
      // The server's message is deliberately generic (no account enumeration).
      setServerError(errorMessage(e));
    }
  });

  return (
    <AuthLayout
      title="Sign in to CareNexus"
      description="Use the email address registered with your care organization."
      footer={
        <div className="grid gap-1.5">
          <p>
            New to CareNexus? <AuthLink to="/register">Create an account</AuthLink>
          </p>
          <p>
            Have a verification code? <AuthLink to="/verify-email">Verify your email</AuthLink>
          </p>
        </div>
      }
    >
      <form onSubmit={onSubmit} noValidate className="grid gap-5">
        {sessionExpired && (
          <Alert variant="info" role="status">
            <Clock aria-hidden />
            <AlertDescription className="text-foreground">Your session has ended. Please sign in again.</AlertDescription>
          </Alert>
        )}
        <FormError message={serverError} />
        <FormField label="Email" error={formState.errors.email?.message} required>
          {(a) => <Input type="email" autoComplete="email" autoFocus {...a} {...register('email')} />}
        </FormField>
        <div className="grid gap-1.5">
          <FormField label="Password" error={formState.errors.password?.message} required>
            {(a) => <PasswordInput autoComplete="current-password" {...a} {...register('password')} />}
          </FormField>
          <Link
            to="/forgot-password"
            className="justify-self-end text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            Forgot password?
          </Link>
        </div>
        <Button type="submit" size="lg" loading={formState.isSubmitting}>
          Sign in
        </Button>
      </form>
    </AuthLayout>
  );
}
