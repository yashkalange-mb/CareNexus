import { joiResolver } from '@hookform/resolvers/joi';
import Joi from 'joi';
import { MailX, RotateCw, Send, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { useAuth } from '@/app/providers/auth-context';
import { PageHeader } from '@/components/common/page-header';
import { StatusBadge } from '@/components/common/status-badge';
import { UserAvatar } from '@/components/common/user-avatar';
import { DataTable } from '@/components/data/data-table';
import { FormError } from '@/components/feedback/form-error';
import { ConfirmDialog } from '@/components/forms/confirm-dialog';
import { FormField } from '@/components/forms/form-field';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useInvitations } from '@/hooks/use-onboarding';
import { notifyError } from '@/lib/errors';
import { formatDateTime, formatRelative } from '@/lib/format';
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
      notifyError(e);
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
          {
            header: 'Patient',
            cell: (r) => (
              <div className="flex min-w-0 items-center gap-3">
                <UserAvatar name={r.patientName} size="sm" />
                <div className="min-w-0">
                  <p className="font-medium">{r.patientName}</p>
                  <p className="truncate text-xs text-muted-foreground">{r.email}</p>
                </div>
              </div>
            ),
          },
          { header: 'Status', cell: (r) => <StatusBadge domain="invitation" status={r.status} size="sm" /> },
          {
            header: 'Email delivery',
            cell: (r) => <StatusBadge domain="delivery" status={r.deliveryStatus} size="sm" />,
            className: 'hidden sm:table-cell',
          },
          {
            header: 'Expires',
            cell: (r) =>
              r.status === 'PENDING' || r.status === 'EXPIRED' ? (
                <time dateTime={r.expiresAt} title={formatDateTime(r.expiresAt)} className="whitespace-nowrap text-muted-foreground">
                  {new Date(r.expiresAt).getTime() < Date.now() ? 'Expired ' : ''}
                  {formatRelative(r.expiresAt)}
                </time>
              ) : (
                <span className="text-subtle-foreground">—</span>
              ),
            className: 'hidden lg:table-cell',
          },
          {
            header: 'Sent',
            cell: (r) => <span className="whitespace-nowrap text-muted-foreground">{formatRelative(r.createdAt)}</span>,
            className: 'hidden xl:table-cell',
          },
          {
            header: 'Actions',
            srOnlyHeader: true,
            className: 'text-right',
            cell: (r) =>
              r.status === 'PENDING' || r.status === 'EXPIRED' ? (
                <div className="flex justify-end gap-1">
                  <ConfirmDialog
                    trigger={
                      <Button size="sm" variant="outline" aria-label={`Resend invitation to ${r.patientName}`}>
                        <RotateCw aria-hidden /> Resend
                      </Button>
                    }
                    title={`Resend invitation to ${r.patientName}?`}
                    description="A new link is emailed and the previous link stops working. The new link expires after 72 hours."
                    confirmLabel="Resend invitation"
                    onConfirm={() => act(() => invitationService.resend(r.id), 'Invitation resent')}
                  />
                  {r.status === 'PENDING' && (
                    <ConfirmDialog
                      trigger={
                        <Button size="sm" variant="ghost-danger" aria-label={`Revoke invitation to ${r.patientName}`}>
                          <MailX aria-hidden /> Revoke
                        </Button>
                      }
                      title={`Revoke invitation to ${r.patientName}?`}
                      description="The link stops working immediately. You can send a new invitation later."
                      confirmLabel="Revoke invitation"
                      destructive
                      onConfirm={() => act(() => invitationService.revoke(r.id), 'Invitation revoked')}
                    />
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
        emptyIcon={Send}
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
      <DialogContent onInteractOutside={(e) => formState.isDirty && e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Invite a patient</DialogTitle>
          <DialogDescription>
            We'll email a secure, single-use link that expires after 72 hours. Use synthetic data only.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="grid gap-4">
          <FormError message={serverError} />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Given name" error={formState.errors.givenName?.message} required>
              {(a) => <Input autoComplete="off" {...a} {...register('givenName')} />}
            </FormField>
            <FormField label="Family name" error={formState.errors.familyName?.message} required>
              {(a) => <Input autoComplete="off" {...a} {...register('familyName')} />}
            </FormField>
          </div>
          <FormField label="Email" error={formState.errors.email?.message} required>
            {(a) => <Input type="email" autoComplete="off" {...a} {...register('email')} />}
          </FormField>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={formState.isSubmitting}>
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" loading={formState.isSubmitting}>
              <Send aria-hidden /> Send invitation
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
