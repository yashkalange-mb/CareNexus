import { joiResolver } from '@hookform/resolvers/joi';
import Joi from 'joi';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { useAuth } from '@/app/providers/auth-context';
import { PageHeader } from '@/components/common/page-header';
import { FormError } from '@/components/feedback/form-error';
import { FormField } from '@/components/forms/form-field';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { confirmPasswordField, newPasswordField } from '@/lib/validation';
import { errorMessage } from '@/services/api-error';
import { authService } from '@/services/auth.service';

interface ChangePasswordForm {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}
const schema = Joi.object<ChangePasswordForm>({
  currentPassword: Joi.string().required().messages({ 'string.empty': 'Enter your current password' }),
  newPassword: newPasswordField
    .invalid(Joi.ref('currentPassword'))
    .messages({ 'any.invalid': 'Choose a password different from the current one' }),
  confirmPassword: confirmPasswordField('newPassword'),
});

export function AccountSecurityPage() {
  const { user } = useAuth();
  const [serverError, setServerError] = useState<string>();
  const { register, handleSubmit, formState, reset } = useForm<ChangePasswordForm>({
    resolver: joiResolver(schema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const onSubmit = handleSubmit(async ({ currentPassword, newPassword }) => {
    setServerError(undefined);
    try {
      await authService.changePassword(currentPassword, newPassword);
      reset();
      toast.success('Password changed. Other sessions were signed out.');
    } catch (e) {
      setServerError(errorMessage(e));
    }
  });

  return (
    <>
      <PageHeader title="Account security" description="Manage how you sign in to CareNexus." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Sign-in details</CardTitle>
            <CardDescription>Your email address is your sign-in name.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm">
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">Email</span>
              <span className="truncate font-medium">{user?.email}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">Email verification</span>
              <Badge variant={user?.emailVerified ? 'default' : 'secondary'}>
                {user?.emailVerified ? 'Verified' : 'Not verified'}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Email verification confirms you control this address. It is not a verification of your legal identity.
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Change password</CardTitle>
            <CardDescription>Changing your password signs out all your other sessions.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onSubmit} noValidate className="grid gap-4">
              <FormError message={serverError} />
              <FormField label="Current password" error={formState.errors.currentPassword?.message} required>
                {(a) => (
                  <Input type="password" autoComplete="current-password" {...a} {...register('currentPassword')} />
                )}
              </FormField>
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
              <Button type="submit" disabled={formState.isSubmitting} className="justify-self-start">
                {formState.isSubmitting ? 'Saving…' : 'Change password'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
