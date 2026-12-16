import { joiResolver } from '@hookform/resolvers/joi';
import Joi from 'joi';
import { ShieldPlus, X } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { ROLE_LABEL } from '@/app/config/navigation';
import { useAuth } from '@/app/providers/auth-context';
import { PageHeader } from '@/components/common/page-header';
import { StatusBadge } from '@/components/common/status-badge';
import { DataTable } from '@/components/data/data-table';
import { FormError } from '@/components/feedback/form-error';
import { ConfirmDialog } from '@/components/forms/confirm-dialog';
import { FormField } from '@/components/forms/form-field';
import { ReasonDialog } from '@/components/forms/reason-dialog';
import { SearchInput } from '@/components/forms/search-input';
import { Badge } from '@/components/ui/badge';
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAsyncResource } from '@/hooks/use-async-resource';
import { formatDateTime } from '@/lib/format';
import { emailField } from '@/lib/validation';
import { adminService } from '@/services/admin.service';
import { errorMessage } from '@/services/api-error';
import type { Role } from '@/types/auth';

export function UsersPage() {
  const { activeMembership, user: me } = useAuth();
  const orgId = activeMembership?.organizationId;
  const [search, setSearch] = useState('');
  const [role, setRole] = useState<Role | 'ALL'>('ALL');
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const users = useAsyncResource(
    `admin:users:${orgId}:${search}:${role}:${page}`,
    (s) =>
      adminService.users(
        { organizationId: orgId!, page, pageSize, search, role: role === 'ALL' ? undefined : role },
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
      toast.error(errorMessage(e));
    }
  };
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
          <>
            <SearchInput
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder="Search name or email"
            />
            <Select
              value={role}
              onValueChange={(v) => {
                setRole(v as Role | 'ALL');
                setPage(1);
              }}
            >
              <SelectTrigger className="w-44" aria-label="Role filter">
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
          </>
        }
        columns={[
          {
            header: 'Name',
            cell: (u) => (
              <div>
                <p className="font-medium">{u.fullName}</p>
                <p className="text-xs text-muted-foreground">{u.email}</p>
              </div>
            ),
          },
          {
            header: 'Roles',
            cell: (u) => (
              <div className="flex flex-wrap gap-1">
                {u.memberships.map((m) => (
                  <Badge key={m.id} variant="secondary" className="gap-1">
                    {ROLE_LABEL[m.role]}
                    {u.id !== me?.id && (
                      <ConfirmDialog
                        trigger={
                          <button
                            type="button"
                            aria-label={`Revoke ${ROLE_LABEL[m.role]} from ${u.fullName}`}
                            className="rounded hover:text-destructive"
                          >
                            <X className="size-3" aria-hidden />
                          </button>
                        }
                        title={`Revoke ${ROLE_LABEL[m.role]} from ${u.fullName}?`}
                        description="Their sessions end immediately and access granted by this role is removed. The change is audited."
                        confirmLabel="Revoke role"
                        onConfirm={() => act(() => adminService.revokeMembership(m.id), 'Role revoked')}
                      />
                    )}
                  </Badge>
                ))}
              </div>
            ),
          },
          { header: 'Status', cell: (u) => <StatusBadge status={u.status} /> },
          { header: 'Last sign-in', cell: (u) => formatDateTime(u.lastLoginAt), className: 'hidden lg:table-cell' },
          {
            header: 'Actions',
            cell: (u) =>
              u.id === me?.id ? (
                <span className="text-xs text-muted-foreground">You</span>
              ) : (
                <ReasonDialog
                  trigger={
                    <Button size="sm" variant="outline">
                      {u.status === 'DISABLED' ? 'Enable' : 'Disable'}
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
        emptyTitle="No users found"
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
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Grant a role</DialogTitle>
          <DialogDescription>
            The person must already have a verified CareNexus account. Patients normally join through invitations.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="grid gap-4">
          <FormError message={serverError} />
          <FormField label="Account email" error={formState.errors.email?.message} required>
            {(a) => <Input type="email" {...a} {...register('email')} />}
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
          <Button type="submit" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? 'Granting…' : 'Grant role'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
