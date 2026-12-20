import { joiResolver } from '@hookform/resolvers/joi';
import Joi from 'joi';
import { MailX, RotateCw, Send, Stethoscope, UserPlus, Users } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useSearchParams } from 'react-router';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useInvitations, useStaffInvitations } from '@/hooks/use-onboarding';
import { notifyError } from '@/lib/errors';
import { formatDateTime, formatRelative } from '@/lib/format';
import { emailField, requiredText } from '@/lib/validation';
import { type ApiError, errorMessage } from '@/services/api-error';
import { invitationService, staffInvitationService } from '@/services/onboarding.service';
import type { Invitation } from '@/types/onboarding';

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

type Kind = 'patients' | 'clinicians';

/** One page per portal (admin and coordinator) with a tab per invitation kind; the tab is kept in the URL. */
export function InvitationsPage() {
  const { activeMembership } = useAuth();
  const organizationId = activeMembership?.organizationId;
  const [params, setParams] = useSearchParams();
  const kind: Kind = params.get('tab') === 'clinicians' ? 'clinicians' : 'patients';
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const patients = useInvitations({ organizationId, page, pageSize, enabled: kind === 'patients' });
  const clinicians = useStaffInvitations({ organizationId, page, pageSize, enabled: kind === 'clinicians' });
  const active = kind === 'patients' ? patients : clinicians;

  const switchTab = (next: string) => {
    setPage(1);
    setParams(next === 'clinicians' ? { tab: 'clinicians' } : {}, { replace: true });
  };

  return (
    <>
      <PageHeader
        title="Invitations"
        description="Invite patients to start onboarding, or clinicians to join your organization. Links are single-use and expire after 72 hours."
        actions={<InviteDialog kind={kind} organizationId={organizationId} onInvited={() => active.refresh(true)} />}
      />
      <Tabs value={kind} onValueChange={switchTab}>
        <TabsList className="mb-5" aria-label="Invitation type">
          <TabsTrigger value="patients">
            <Users aria-hidden /> Patients
          </TabsTrigger>
          <TabsTrigger value="clinicians">
            <Stethoscope aria-hidden /> Clinicians
          </TabsTrigger>
        </TabsList>
        <TabsContent value="patients">
          <InvitationTable
            kind="patients"
            resource={patients}
            rows={patients.data?.items.map((r) => ({ ...r, name: r.patientName }))}
            page={page}
            pageSize={pageSize}
            onPageChange={setPage}
          />
        </TabsContent>
        <TabsContent value="clinicians">
          <InvitationTable
            kind="clinicians"
            resource={clinicians}
            rows={clinicians.data?.items}
            page={page}
            pageSize={pageSize}
            onPageChange={setPage}
          />
        </TabsContent>
      </Tabs>
    </>
  );
}

interface Row {
  id: string;
  name: string;
  email: string;
  status: Invitation['status'];
  deliveryStatus: Invitation['deliveryStatus'];
  expiresAt: string;
  createdAt: string;
}

function InvitationTable({
  kind,
  resource,
  rows,
  page,
  pageSize,
  onPageChange,
}: {
  kind: Kind;
  resource: { data?: { total: number }; loading: boolean; error?: ApiError; refresh: (silent?: boolean) => void };
  rows: Row[] | undefined;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
}) {
  const service = kind === 'patients' ? invitationService : staffInvitationService;
  const noun = kind === 'patients' ? 'Patient' : 'Clinician';

  const act = async (fn: () => Promise<unknown>, message: string) => {
    try {
      await fn();
      toast.success(message);
      resource.refresh(true);
    } catch (e) {
      notifyError(e);
    }
  };

  return (
    <DataTable
      caption={`${noun} invitations`}
      columns={[
        {
          header: noun,
          cell: (r) => (
            <div className="flex min-w-0 items-center gap-3">
              <UserAvatar name={r.name} size="sm" />
              <div className="min-w-0">
                <p className="font-medium">{r.name}</p>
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
              <time
                dateTime={r.expiresAt}
                title={formatDateTime(r.expiresAt)}
                className="whitespace-nowrap text-muted-foreground"
              >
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
                    <Button size="sm" variant="outline" aria-label={`Resend invitation to ${r.name}`}>
                      <RotateCw aria-hidden /> Resend
                    </Button>
                  }
                  title={`Resend invitation to ${r.name}?`}
                  description="A new link is emailed and the previous link stops working. The new link expires after 72 hours."
                  confirmLabel="Resend invitation"
                  onConfirm={() => act(() => service.resend(r.id), 'Invitation resent')}
                />
                {r.status === 'PENDING' && (
                  <ConfirmDialog
                    trigger={
                      <Button size="sm" variant="ghost-danger" aria-label={`Revoke invitation to ${r.name}`}>
                        <MailX aria-hidden /> Revoke
                      </Button>
                    }
                    title={`Revoke invitation to ${r.name}?`}
                    description="The link stops working immediately. You can send a new invitation later."
                    confirmLabel="Revoke invitation"
                    destructive
                    onConfirm={() => act(() => service.revoke(r.id), 'Invitation revoked')}
                  />
                )}
              </div>
            ) : null,
        },
      ]}
      rows={rows}
      rowKey={(r) => r.id}
      loading={resource.loading}
      error={resource.error}
      onRetry={() => resource.refresh()}
      emptyIcon={Send}
      emptyTitle="No invitations yet"
      emptyDescription={
        kind === 'patients'
          ? 'Invite a patient to start onboarding.'
          : 'Invite a clinician to give them access to your organization.'
      }
      pagination={resource.data ? { page, pageSize, total: resource.data.total, onPageChange } : undefined}
    />
  );
}

function InviteDialog({
  kind,
  organizationId,
  onInvited,
}: {
  kind: Kind;
  organizationId?: string;
  onInvited: () => void;
}) {
  const patient = kind === 'patients';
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
      const inv = await (patient ? invitationService : staffInvitationService).create({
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
          <UserPlus aria-hidden /> {patient ? 'Invite patient' : 'Invite clinician'}
        </Button>
      </DialogTrigger>
      <DialogContent onInteractOutside={(e) => formState.isDirty && e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{patient ? 'Invite a patient' : 'Invite a clinician'}</DialogTitle>
          <DialogDescription>
            {patient
              ? "We'll email a secure, single-use link that expires after 72 hours. Use synthetic data only."
              : "We'll email a secure, single-use link that expires after 72 hours. Accepting it gives them the clinician role in this organization; assign patients to them afterwards from the care team."}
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
