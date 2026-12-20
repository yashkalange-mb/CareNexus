import { joiResolver } from '@hookform/resolvers/joi';
import Joi from 'joi';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { FormError } from '@/components/feedback/form-error';
import { FormField } from '@/components/forms/form-field';
import { PasswordInput } from '@/components/forms/password-input';
import { PasswordRequirements } from '@/components/forms/password-requirements';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { confirmPasswordField, emailField, newPasswordField, requiredText } from '@/lib/validation';
import { errorMessage } from '@/services/api-error';
import { authService } from '@/services/auth.service';
import { AuthLayout, AuthLink } from './auth-layout';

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
  const password = useWatch({ control, name: 'password' });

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
      description="An account on its own doesn't connect you to a care organization. Your care provider will invite you or grant access."
      footer={
        <p>
          Already registered? <AuthLink to="/login">Sign in</AuthLink>
        </p>
      }
    >
      <form onSubmit={onSubmit} noValidate className="grid gap-5">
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
          description={<PasswordRequirements value={password} />}
          required
        >
          {(a) => <PasswordInput autoComplete="new-password" {...a} {...register('password')} />}
        </FormField>
        <FormField label="Confirm password" error={formState.errors.confirmPassword?.message} required>
          {(a) => <PasswordInput autoComplete="new-password" {...a} {...register('confirmPassword')} />}
        </FormField>
        <div className="grid gap-1.5">
          <div className="flex items-start gap-2.5">
            <Controller
              control={control}
              name="acceptTerms"
              render={({ field }) => (
                <Checkbox
                  id="acceptTerms"
                  className="mt-0.5"
                  checked={field.value}
                  onCheckedChange={(v) => field.onChange(v === true)}
                  aria-invalid={Boolean(formState.errors.acceptTerms)}
                  aria-describedby={formState.errors.acceptTerms ? 'acceptTerms-error' : undefined}
                />
              )}
            />
            <Label htmlFor="acceptTerms" className="text-sm leading-snug font-normal">
              I accept the CareNexus terms of use and privacy notice.
            </Label>
          </div>
          {formState.errors.acceptTerms && (
            <p id="acceptTerms-error" role="alert" className="text-sm text-destructive">
              {formState.errors.acceptTerms.message}
            </p>
          )}
        </div>
        <Button type="submit" size="lg" loading={formState.isSubmitting}>
          Create account
        </Button>
      </form>
    </AuthLayout>
  );
}
