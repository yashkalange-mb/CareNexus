import { joiResolver } from '@hookform/resolvers/joi';
import Joi from 'joi';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { FormError } from '@/components/feedback/form-error';
import { FormField } from '@/components/forms/form-field';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { confirmPasswordField, emailField, newPasswordField, requiredText } from '@/lib/validation';
import { errorMessage } from '@/services/api-error';
import { authService } from '@/services/auth.service';
import { AuthLayout } from './auth-layout';

interface RegisterForm {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
  acceptTerms: boolean;
}
const schema = Joi.object<RegisterForm>({
  fullName: requiredText('your full name'),
  email: emailField,
  password: newPasswordField,
  confirmPassword: confirmPasswordField('password'),
  acceptTerms: Joi.boolean().valid(true).required().messages({ 'any.only': 'You must accept the terms to continue' }),
});

export function RegisterPage() {
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string>();
  const { register, control, handleSubmit, formState } = useForm<RegisterForm>({
    resolver: joiResolver(schema),
    defaultValues: { fullName: '', email: '', password: '', confirmPassword: '', acceptTerms: false },
  });

  const onSubmit = handleSubmit(async ({ fullName, email, password }) => {
    setServerError(undefined);
    try {
      await authService.register({ fullName: fullName.trim(), email: email.trim(), password, acceptTerms: true });
      navigate('/verify-email', { state: { email: email.trim() } });
    } catch (e) {
      setServerError(errorMessage(e));
    }
  });

  return (
    <AuthLayout
      title="Create your account"
      description="Creating an account does not give access to any organization. Your care provider will invite you or grant access."
      footer={
        <>
          Already registered?{' '}
          <Link className="font-medium text-primary underline-offset-4 hover:underline" to="/login">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="grid gap-4">
        <FormError message={serverError} />
        <FormField label="Full name" error={formState.errors.fullName?.message} required>
          {(a) => <Input autoComplete="name" {...a} {...register('fullName')} />}
        </FormField>
        <FormField label="Email" error={formState.errors.email?.message} required>
          {(a) => <Input type="email" autoComplete="email" {...a} {...register('email')} />}
        </FormField>
        <FormField
          label="Password"
          error={formState.errors.password?.message}
          description="At least 12 characters, including a letter and a digit."
          required
        >
          {(a) => <Input type="password" autoComplete="new-password" {...a} {...register('password')} />}
        </FormField>
        <FormField label="Confirm password" error={formState.errors.confirmPassword?.message} required>
          {(a) => <Input type="password" autoComplete="new-password" {...a} {...register('confirmPassword')} />}
        </FormField>
        <div className="grid gap-1.5">
          <div className="flex items-start gap-2">
            <Controller
              control={control}
              name="acceptTerms"
              render={({ field }) => (
                <Checkbox
                  id="acceptTerms"
                  checked={field.value}
                  onCheckedChange={(v) => field.onChange(v === true)}
                  aria-invalid={Boolean(formState.errors.acceptTerms)}
                />
              )}
            />
            <Label htmlFor="acceptTerms" className="text-sm leading-snug font-normal">
              I accept the CareNexus terms of use and privacy notice.
            </Label>
          </div>
          {formState.errors.acceptTerms && (
            <p role="alert" className="text-sm text-destructive">
              {formState.errors.acceptTerms.message}
            </p>
          )}
        </div>
        <Button type="submit" disabled={formState.isSubmitting}>
          {formState.isSubmitting ? 'Creating account…' : 'Create account'}
        </Button>
      </form>
    </AuthLayout>
  );
}
