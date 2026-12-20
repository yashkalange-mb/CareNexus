import { joiResolver } from '@hookform/resolvers/joi';
import Joi from 'joi';
import { ShieldPlus, UserCog, Users, X } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { ROLE_LABEL } from '@/app/config/navigation';
import { useAuth } from '@/app/providers/auth-context';
import { PageHeader } from '@/components/common/page-header';
import { StatusBadge, Tag } from '@/components/common/status-badge';
import { UserAvatar } from '@/components/common/user-avatar';
import { DataTable } from '@/components/data/data-table';
import { FilterBar } from '@/components/data/filter-bar';
import { FormError } from '@/components/feedback/form-error';
import { ConfirmDialog } from '@/components/forms/confirm-dialog';
import { FormField } from '@/components/forms/form-field';
import { ReasonDialog } from '@/components/forms/reason-dialog';
import { SearchInput } from '@/components/forms/search-input';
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAsyncResource } from '@/hooks/use-async-resource';
import { notifyError } from '@/lib/errors';
import { formatDateTime, formatRelative } from '@/lib/format';
import { statusLabel } from '@/lib/status';
import { emailField } from '@/lib/validation';
import { adminService } from '@/services/admin.service';
import { errorMessage } from '@/services/api-error';
import type { Role } from '@/types/auth';

export function UsersPage() {
  const { activeMembership, user: me } = useAuth();
  const orgId = activeMembership?.organizationId;
  const [search, setSearch] = useState('');
  const [role, setRole] = useState<Role | 'ALL'>('ALL');
  const [status, setStatus] = useState<string>('ALL');
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const users = useAsyncResource(
    `admin:users:${orgId}:${search}:${role}:${status}:${page}`,
    (s) =>
      adminService.users(
        {
          organizationId: orgId!,
          page,
          pageSize,
          search,
          role: role === 'ALL' ? undefined : role,
          status: status === 'ALL' ? undefined : status,
        },
        s,
      ),
    {
      enabled: Boolean(orgId),
    },
  );
  const act = async (fn: () => Promise<unknown>, msg: string) => {
    try {
      await fn();
      toast.success(msg);
      users.refresh(true);
    } catch (e) {
      notifyError(e);
    }
  };
  const filtered = search !== '' || role !== 'ALL' || status !== 'ALL';
  return (
    <>
      <PageHeader
        title="Users & roles"
        description="Roles are granted per organization. You cannot change your own roles or status; every change is audited and signs the affected user out."
        actions={orgId && <GrantRoleDialog organizationId={orgId} onGranted={() => users.refresh(true)} />}
      />
      <DataTable
        caption="Organization members"
        toolbar={
          <FilterBar
            active={filtered}
            onReset={() => {
              setSearch('');
              setRole('ALL');
              setStatus('ALL');
              setPage(1);
            }}
          >
            <SearchInput
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder="Search name or email"
              label="Search users"
            />
            <Select
              value={role}
              onValueChange={(v) => {
                setRole(v as Role | 'ALL');
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full sm:w-40" aria-label="Role filter">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All roles</SelectItem>
                {(['PATIENT', 'CLINICIAN', 'COORDINATOR', 'ADMIN'] as const).map((r) => (
                  <SelectItem key={r} value={r}>
                    {ROLE_LABEL[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={status}
              onValueChange={(v) => {
                setStatus(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full sm:w-40" aria-label="Account status filter">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All statuses</SelectItem>
                {(['ACTIVE', 'PENDING_VERIFICATION', 'DISABLED'] as const).map((st) => (
                  <SelectItem key={st} value={st}>
                    {statusLabel('account', st)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FilterBar>
        }
        columns={[
          {
            header: 'Name',
            cell: (u) => (
              <div className="flex min-w-0 items-center gap-3">
                <UserAvatar name={u.fullName} size="sm" />
                <div className="min-w-0">
                  <p className="flex items-center gap-2 font-medium">
                    {u.fullName}
                    {u.id === me?.id && <Tag tone="primary">You</Tag>}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                </div>
              </div>
            ),
          },
          {
            header: 'Roles',
            cell: (u) => (
              <div className="flex flex-wrap gap-1">
                {u.memberships.map((m) => (
                  <span
                    key={m.id}
                    className="inline-flex items-center gap-0.5 rounded-md border bg-surface-muted py-0.5 pr-0.5 pl-2 text-xs font-medium"
                  >
                    {ROLE_LABEL[m.role]}
                    {u.id !== me?.id && (
                      <ConfirmDialog
                        trigger={
                          <button
                            type="button"
                            aria-label={`Revoke ${ROLE_LABEL[m.role]} from ${u.fullName}`}
                            className="flex size-5 items-center justify-center rounded text-muted-foreground hover:bg-destructive-soft hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                          >
                            <X className="size-3" aria-hidden />
                          </button>
                        }
                        title={`Revoke ${ROLE_LABEL[m.role]} from ${u.fullName}?`}
                        description="Their sessions end immediately and access granted by this role is removed. The change is audited."
                        confirmLabel="Revoke role"
                        destructive
                        onConfirm={() => act(() => adminService.revokeMembership(m.id), 'Role revoked')}
                      />
                    )}
                    {u.id === me?.id && <span className="w-1.5" aria-hidden />}
                  </span>
                ))}
              </div>
            ),
          },
          { header: 'Status', cell: (u) => <StatusBadge domain="account" status={u.status} size="sm" /> },
          {
            header: 'Last sign-in',
            cell: (u) =>
              u.lastLoginAt ? (
                <time dateTime={u.lastLoginAt} title={formatDateTime(u.lastLoginAt)} className="whitespace-nowrap text-muted-foreground">
                  {formatRelative(u.lastLoginAt)}
                </time>
              ) : (
                <span className="text-subtle-foreground">Never</span>
              ),
            className: 'hidden lg:table-cell',
          },
          {
            header: 'Actions',
            srOnlyHeader: true,
            className: 'text-right',
            cell: (u) =>
              u.id === me?.id ? (
                <span className="text-xs text-muted-foreground">Can't change your own account</span>
              ) : (
                <ReasonDialog
                  trigger={
                    <Button
                      size="sm"
                      variant={u.status === 'DISABLED' ? 'outline' : 'ghost-danger'}
                      aria-label={`${u.status === 'DISABLED' ? 'Enable' : 'Disable'} ${u.fullName}`}
                    >
                      <UserCog aria-hidden /> {u.status === 'DISABLED' ? 'Enable' : 'Disable'}
                    </Button>
                  }
                  title={`${u.status === 'DISABLED' ? 'Enable' : 'Disable'} ${u.fullName}`}
                  description={
                    u.status === 'DISABLED'
                      ? 'The user will be able to sign in again.'
                      : 'All of this user’s sessions end immediately and they cannot sign in.'
                  }
                  confirmLabel={u.status === 'DISABLED' ? 'Enable account' : 'Disable account'}
                  destructive={u.status !== 'DISABLED'}
                  onConfirm={(reason) =>
                    act(
                      () =>
                        adminService.setStatus(u.id, orgId!, u.status === 'DISABLED' ? 'ACTIVE' : 'DISABLED', reason),
                      'Account updated',
                    )
                  }
                />
              ),
          },
        ]}
        rows={users.data?.items}
        rowKey={(u) => u.id}
        loading={users.loading}
        error={users.error}
        onRetry={() => users.refresh()}
        emptyIcon={Users}
        emptyTitle={filtered ? 'No users match these filters' : 'No users yet'}
        pagination={users.data ? { page, pageSize, total: users.data.total, onPageChange: setPage } : undefined}
      />
    </>
  );
}

interface GrantForm {
  email: string;
  role: Role | '';
}
const grantSchema = Joi.object<GrantForm>({
  email: emailField,
  role: Joi.string()
    .valid('PATIENT', 'CLINICIAN', 'COORDINATOR', 'ADMIN')
    .required()
    .messages({ 'any.only': 'Choose a role' }),
});

function GrantRoleDialog({ organizationId, onGranted }: { organizationId: string; onGranted: () => void }) {
  const [open, setOpen] = useState(false);
  const [serverError, setServerError] = useState<string>();
  const { register, control, handleSubmit, formState, reset } = useForm<GrantForm>({
    resolver: joiResolver(grantSchema),
    defaultValues: { email: '', role: '' },
  });
  const submit = handleSubmit(async (v) => {
    setServerError(undefined);
    try {
      await adminService.grantRole(organizationId, v.email.trim(), v.role as Role);
      toast.success('Role granted');
      reset();
      setOpen(false);
      onGranted();
    } catch (e) {
      setServerError(errorMessage(e));
    }
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <ShieldPlus aria-hidden /> Grant role
        </Button>
      </DialogTrigger>
      <DialogContent onInteractOutside={(e) => formState.isDirty && e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Grant a role</DialogTitle>
          <DialogDescription>
            The person must already have a verified CareNexus account. Patients normally join through invitations.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="grid gap-4">
          <FormError message={serverError} />
          <FormField label="Account email" error={formState.errors.email?.message} required>
            {(a) => <Input type="email" autoComplete="off" {...a} {...register('email')} />}
          </FormField>
          <FormField label="Role" error={formState.errors.role?.message} required>
            {(a) => (
              <Controller
                control={control}
                name="role"
                render={({ field }) => (
                  <Select value={field.value || undefined} onValueChange={field.onChange}>
                    <SelectTrigger id={a.id} className="w-full">
                      <SelectValue placeholder="Choose a role" />
                    </SelectTrigger>
                    <SelectContent>
                      {(['CLINICIAN', 'COORDINATOR', 'ADMIN', 'PATIENT'] as const).map((r) => (
                        <SelectItem key={r} value={r}>
                          {ROLE_LABEL[r]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            )}
          </FormField>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={formState.isSubmitting}>
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" loading={formState.isSubmitting}>
              Grant role
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
