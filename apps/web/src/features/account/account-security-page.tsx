import { joiResolver } from '@hookform/resolvers/joi';
import Joi from 'joi';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { useAuth } from '@/app/providers/auth-context';
import { PageHeader } from '@/components/common/page-header';
import { FormError } from '@/components/feedback/form-error';
import { FormField } from '@/components/forms/form-field';
import { PasswordInput } from '@/components/forms/password-input';
import { PasswordRequirements } from '@/components/forms/password-requirements';
import { Tag } from '@/components/common/status-badge';
import { UserAvatar } from '@/components/common/user-avatar';
import { ROLE_LABEL } from '@/app/config/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
  const { user, activeMembership } = useAuth();
  const [serverError, setServerError] = useState<string>();
  const { register, control, handleSubmit, formState, reset } = useForm<ChangePasswordForm>({
    resolver: joiResolver(schema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const newPassword = useWatch({ control, name: 'newPassword' });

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
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Sign-in details</CardTitle>
            <CardDescription>Your email address is your sign-in name.</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-[minmax(0,1fr)] gap-4 text-sm">
            <div className="flex items-center gap-3">
              <UserAvatar name={user?.fullName ?? ''} size="lg" />
              <div className="min-w-0">
                <p className="truncate font-medium">{user?.fullName}</p>
                <p className="truncate text-muted-foreground">{user?.email}</p>
              </div>
            </div>
            <dl className="grid grid-cols-[minmax(0,1fr)] gap-3 border-t pt-4">
              {activeMembership && (
                <div className="flex items-center justify-between gap-4">
                  <dt className="shrink-0 text-muted-foreground">Current workspace</dt>
                  <dd className="min-w-0 truncate text-right font-medium">
                    {activeMembership.organizationName} · {ROLE_LABEL[activeMembership.role]}
                  </dd>
                </div>
              )}
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted-foreground">Email verification</dt>
                <dd>
                  <Tag tone={user?.emailVerified ? 'success' : 'warning'}>
                    {user?.emailVerified ? 'Verified' : 'Not verified'}
                  </Tag>
                </dd>
              </div>
            </dl>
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
                {(a) => <PasswordInput autoComplete="current-password" {...a} {...register('currentPassword')} />}
              </FormField>
              <FormField
                label="New password"
                error={formState.errors.newPassword?.message}
                description={<PasswordRequirements value={newPassword} />}
                required
              >
                {(a) => <PasswordInput autoComplete="new-password" {...a} {...register('newPassword')} />}
              </FormField>
              <FormField label="Confirm new password" error={formState.errors.confirmPassword?.message} required>
                {(a) => <PasswordInput autoComplete="new-password" {...a} {...register('confirmPassword')} />}
              </FormField>
              <Button type="submit" loading={formState.isSubmitting} className="justify-self-start">
                Change password
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
