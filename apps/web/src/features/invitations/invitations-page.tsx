import { joiResolver } from '@hookform/resolvers/joi';
import Joi from 'joi';
import { UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { useAuth } from '@/app/providers/auth-context';
import { PageHeader } from '@/components/common/page-header';
import { StatusBadge } from '@/components/common/status-badge';
import { DataTable } from '@/components/data/data-table';
import { FormError } from '@/components/feedback/form-error';
import { FormField } from '@/components/forms/form-field';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useInvitations } from '@/hooks/use-onboarding';
import { formatDateTime } from '@/lib/format';
import { emailField, requiredText } from '@/lib/validation';
import { errorMessage } from '@/services/api-error';
import { invitationService } from '@/services/onboarding.service';

interface InviteForm {
  givenName: string;
  familyName: string;
  email: string;
}
const schema = Joi.object<InviteForm>({
  givenName: requiredText('a given name'),
  familyName: requiredText('a family name'),
  email: emailField,
});

export function InvitationsPage() {
  const { activeMembership } = useAuth();
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const invitations = useInvitations({ organizationId: activeMembership?.organizationId, page, pageSize });

  const act = async (fn: () => Promise<unknown>, message: string) => {
    try {
      await fn();
      toast.success(message);
      invitations.refresh(true);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <>
      <PageHeader
        title="Patient invitations"
        description="Invitation links are single-use and expire after 72 hours."
        actions={
          <InviteDialog organizationId={activeMembership?.organizationId} onInvited={() => invitations.refresh(true)} />
        }
      />
      <DataTable
        caption="Patient invitations"
        columns={[
          { header: 'Patient', cell: (r) => <span className="font-medium">{r.patientName}</span> },
          { header: 'Email', cell: (r) => r.email, className: 'hidden md:table-cell' },
          { header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
          {
            header: 'Email delivery',
            cell: (r) => <StatusBadge status={r.deliveryStatus} />,
            className: 'hidden sm:table-cell',
          },
          { header: 'Expires', cell: (r) => formatDateTime(r.expiresAt), className: 'hidden lg:table-cell' },
          {
            header: 'Actions',
            cell: (r) =>
              r.status === 'PENDING' || r.status === 'EXPIRED' ? (
                <div className="flex gap-1">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => act(() => invitationService.resend(r.id), 'Invitation resent')}
                  >
                    Resend
                  </Button>
                  {r.status === 'PENDING' && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => act(() => invitationService.revoke(r.id), 'Invitation revoked')}
                    >
                      Revoke
                    </Button>
                  )}
                </div>
              ) : null,
          },
        ]}
        rows={invitations.data?.items}
        rowKey={(r) => r.id}
        loading={invitations.loading}
        error={invitations.error}
        onRetry={() => invitations.refresh()}
        emptyTitle="No invitations yet"
        emptyDescription="Invite a patient to start onboarding."
        pagination={
          invitations.data ? { page, pageSize, total: invitations.data.total, onPageChange: setPage } : undefined
        }
      />
    </>
  );
}

function InviteDialog({ organizationId, onInvited }: { organizationId?: string; onInvited: () => void }) {
  const [open, setOpen] = useState(false);
  const [serverError, setServerError] = useState<string>();
  const { register, handleSubmit, formState, reset } = useForm<InviteForm>({
    resolver: joiResolver(schema),
    defaultValues: { givenName: '', familyName: '', email: '' },
  });
  const submit = handleSubmit(async (v) => {
    if (!organizationId) return;
    setServerError(undefined);
    try {
      const inv = await invitationService.create({
        organizationId,
        givenName: v.givenName.trim(),
        familyName: v.familyName.trim(),
        email: v.email.trim(),
      });
      toast[inv.deliveryStatus === 'SENT' ? 'success' : 'warning'](
        inv.deliveryStatus === 'SENT'
          ? 'Invitation sent'
          : 'Invitation created, but the email could not be sent. Use Resend.',
      );
      reset();
      setOpen(false);
      onInvited();
    } catch (e) {
      setServerError(errorMessage(e));
    }
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <UserPlus aria-hidden /> Invite patient
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite a patient</DialogTitle>
          <DialogDescription>
            We'll email a secure, single-use link. Use synthetic data in development.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="grid gap-4">
          <FormError message={serverError} />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Given name" error={formState.errors.givenName?.message} required>
              {(a) => <Input {...a} {...register('givenName')} />}
            </FormField>
            <FormField label="Family name" error={formState.errors.familyName?.message} required>
              {(a) => <Input {...a} {...register('familyName')} />}
            </FormField>
          </div>
          <FormField label="Email" error={formState.errors.email?.message} required>
            {(a) => <Input type="email" {...a} {...register('email')} />}
          </FormField>
          <Button type="submit" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? 'Sending…' : 'Send invitation'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
