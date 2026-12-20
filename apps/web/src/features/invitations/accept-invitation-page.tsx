import { joiResolver } from '@hookform/resolvers/joi';
import Joi from 'joi';
import { LinkIcon } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { useAuth } from '@/app/providers/auth-context';
import { FormError } from '@/components/feedback/form-error';
import { FullPageLoader } from '@/components/feedback/page-states';
import { FormField } from '@/components/forms/form-field';
import { PasswordInput } from '@/components/forms/password-input';
import { PasswordRequirements } from '@/components/forms/password-requirements';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AuthLayout, AuthLink, AuthStatusIcon } from '@/features/auth/auth-layout';
import { useAsyncResource } from '@/hooks/use-async-resource';
import { confirmPasswordField, emailField, newPasswordField } from '@/lib/validation';
import { errorMessage } from '@/services/api-error';
import { invitationService, staffInvitationService } from '@/services/onboarding.service';

/** The invitation token arrives in the URL fragment (never sent to servers) and is kept in memory only. */
const readToken = () => window.location.hash.match(/token=([A-Za-z0-9_-]+)/)?.[1] ?? null;

interface NewAccountForm {
  password: string;
  confirmPassword: string;
  acceptTerms: boolean;
}
const newAccountSchema = Joi.object<NewAccountForm>({
  password: newPasswordField,
  confirmPassword: confirmPasswordField('password'),
  acceptTerms: Joi.boolean().valid(true).required().messages({ 'any.only': 'You must accept the terms to continue' }),
});

interface SignInForm {
  email: string;
  password: string;
}
const signInSchema = Joi.object<SignInForm>({
  email: emailField,
  password: Joi.string().required().messages({ 'string.empty': 'Enter your password' }),
});

/** Each invitation kind has its own API and lands the invitee in its own portal. */
const KINDS = {
  patient: {
    service: invitationService,
    portal: '/patient',
    joining: 'Accepting connects you to',
    askFrom: 'your care coordinator',
  },
  clinician: {
    service: staffInvitationService,
    portal: '/clinician',
    joining: 'Accepting adds you as a clinician in',
    askFrom: 'your organization administrator or care coordinator',
  },
} as const;

export function AcceptInvitationPage({ kind = 'patient' }: { kind?: keyof typeof KINDS }) {
  const { service, portal, joining, askFrom } = KINDS[kind];
  const [token] = useState(readToken);
  const navigate = useNavigate();
  const { login, refresh } = useAuth();
  const [serverError, setServerError] = useState<string>();
  const invitation = useAsyncResource(`invitation:${kind}:${token}`, () => service.inspect(token!), {
    enabled: Boolean(token),
  });
  const newAccount = useForm<NewAccountForm>({
    resolver: joiResolver(newAccountSchema),
    defaultValues: { password: '', confirmPassword: '', acceptTerms: false },
  });
  const newPassword = useWatch({ control: newAccount.control, name: 'password' });
  const signIn = useForm<SignInForm>({
    resolver: joiResolver(signInSchema),
    defaultValues: { email: '', password: '' },
  });

  const finish = async (result: { requiresEmailVerification: boolean; email: string }) => {
    window.history.replaceState(null, '', window.location.pathname);
    if (result.requiresEmailVerification) {
      toast.success('Invitation accepted. Check your email for a verification code.');
      navigate('/verify-email', { replace: true, state: { email: result.email } });
    } else {
      await refresh();
      toast.success('Invitation accepted.');
      navigate(portal, { replace: true });
    }
  };

  const acceptNew = newAccount.handleSubmit(async ({ password }) => {
    setServerError(undefined);
    try {
      await finish(await service.accept({ token: token!, password, acceptTerms: true }));
    } catch (e) {
      setServerError(errorMessage(e));
    }
  });

  const acceptExisting = signIn.handleSubmit(async ({ email, password }) => {
    setServerError(undefined);
    try {
      if (!invitation.data?.signedInAsInvitee) await login(email.trim(), password);
      await finish(await service.accept({ token: token! }));
    } catch (e) {
      setServerError(errorMessage(e));
    }
  });

  if (!token || invitation.error) {
    return (
      <AuthLayout
        icon={
          <AuthStatusIcon tone="warning">
            <LinkIcon />
          </AuthStatusIcon>
        }
        title="This invitation can't be used"
        description="Invitation links work once and expire. The link may also have been cut off when it was copied."
        footer={<AuthLink to="/login">Go to sign in</AuthLink>}
      >
        <FormError message={invitation.error?.message ?? 'This invitation link is incomplete.'} />
        <p className="mt-4 text-sm text-muted-foreground">
          Ask {askFrom} to send a new invitation. If you already accepted it, sign in instead.
        </p>
        <Button asChild variant="outline" size="lg" className="mt-6 w-full">
          <Link to="/login">Sign in</Link>
        </Button>
      </AuthLayout>
    );
  }
  if (invitation.loading || !invitation.data) return <FullPageLoader />;
  const inv = invitation.data;

  return (
    <AuthLayout
      title={`Join ${inv.organizationName}`}
      description={
        <>
          Hello {inv.givenName}. This invitation was sent to{' '}
          <span className="font-medium text-foreground">{inv.email}</span>. {joining} {inv.organizationName} on
          CareNexus.
        </>
      }
      footer={<p>Not you? Ignore this invitation, or contact {inv.organizationName}.</p>}
    >
      <FormError message={serverError} />
      {inv.accountExists ? (
        <form onSubmit={acceptExisting} noValidate className="mt-2 grid gap-5">
          {inv.signedInAsInvitee ? (
            <p className="text-sm text-muted-foreground">You're signed in with the invited account.</p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">You already have a CareNexus account. Sign in to accept.</p>
              <FormField label="Email" error={signIn.formState.errors.email?.message} required>
                {(a) => <Input type="email" autoComplete="email" {...a} {...signIn.register('email')} />}
              </FormField>
              <FormField label="Password" error={signIn.formState.errors.password?.message} required>
                {(a) => <PasswordInput autoComplete="current-password" {...a} {...signIn.register('password')} />}
              </FormField>
            </>
          )}
          <Button type="submit" size="lg" loading={signIn.formState.isSubmitting}>
            Accept invitation
          </Button>
        </form>
      ) : (
        <form onSubmit={acceptNew} noValidate className="mt-2 grid gap-5">
          <FormField
            label="Create a password"
            error={newAccount.formState.errors.password?.message}
            description={<PasswordRequirements value={newPassword} />}
            required
          >
            {(a) => <PasswordInput autoComplete="new-password" {...a} {...newAccount.register('password')} />}
          </FormField>
          <FormField label="Confirm password" error={newAccount.formState.errors.confirmPassword?.message} required>
            {(a) => <PasswordInput autoComplete="new-password" {...a} {...newAccount.register('confirmPassword')} />}
          </FormField>
          <div className="grid gap-1.5">
            <div className="flex items-start gap-2.5">
              <Controller
                control={newAccount.control}
                name="acceptTerms"
                render={({ field }) => (
                  <Checkbox
                    id="inv-terms"
                    className="mt-0.5"
                    checked={field.value}
                    onCheckedChange={(v) => field.onChange(v === true)}
                    aria-invalid={Boolean(newAccount.formState.errors.acceptTerms)}
                  />
                )}
              />
              <Label htmlFor="inv-terms" className="text-sm leading-snug font-normal">
                I accept the CareNexus terms of use and privacy notice.
              </Label>
            </div>
            {newAccount.formState.errors.acceptTerms && (
              <p role="alert" className="text-sm text-destructive">
                {newAccount.formState.errors.acceptTerms.message}
              </p>
            )}
          </div>
          <Button type="submit" size="lg" loading={newAccount.formState.isSubmitting}>
            Accept and create account
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
