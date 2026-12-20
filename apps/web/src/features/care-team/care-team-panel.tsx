import { joiResolver } from '@hookform/resolvers/joi';
import Joi from 'joi';
import { Search, UserPlus, UsersRound } from 'lucide-react';
import { useId, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { Section } from '@/components/common/section';
import { Tag } from '@/components/common/status-badge';
import { UserAvatar } from '@/components/common/user-avatar';
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/page-states';
import { FormError } from '@/components/feedback/form-error';
import { FormField } from '@/components/forms/form-field';
import { ReasonDialog } from '@/components/forms/reason-dialog';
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
import { Textarea } from '@/components/ui/textarea';
import { useCareTeam, useStaff } from '@/hooks/use-patients';
import { notifyError } from '@/lib/errors';
import { formatDate } from '@/lib/format';
import { RESPONSIBILITY_LABEL } from '@/lib/labels';
import { cn } from '@/lib/utils';
import { errorMessage } from '@/services/api-error';
import { careTeamService } from '@/services/patient.service';
import type { CareTeamMember, Responsibility } from '@/types/patients';

export function CareTeamPanel({
  patientId,
  organizationId,
  canManage,
}: {
  patientId: string;
  organizationId: string;
  canManage: boolean;
}) {
  const team = useCareTeam(patientId);
  const active = team.data?.active ?? [];
  return (
    <div className="grid gap-6">
      <Section
        title="Current care team"
        description="People with access to this patient's records through their care-team assignment."
        card
        actions={
          canManage ? (
            <AssignDialog
              patientId={patientId}
              organizationId={organizationId}
              currentMemberIds={active.map((m) => m.userId)}
              onAssigned={() => team.refresh(true)}
            />
          ) : undefined
        }
      >
        {team.loading && !team.data ? (
          <LoadingState rows={2} />
        ) : team.error ? (
          <ErrorState error={team.error} onRetry={() => team.refresh()} compact />
        ) : active.length === 0 ? (
          <EmptyState
            compact
            icon={UsersRound}
            title="No care team assigned"
            description={canManage ? 'Assign a clinician so care plans can be created for this patient.' : undefined}
          />
        ) : (
          <ul className="-mx-5 -mb-5 divide-y border-t">
            {active.map((m) => (
              <MemberRow key={m.assignmentId} member={m} canManage={canManage} onEnd={async (reason) => {
                try {
                  await careTeamService.end(patientId, m.assignmentId, reason);
                  toast.success('Assignment ended');
                  team.refresh(true);
                } catch (e) {
                  notifyError(e);
                }
              }} />
            ))}
          </ul>
        )}
      </Section>
      {canManage && team.data && team.data.history.length > 0 && (
        <Section title="Assignment history" description="Ended assignments are kept for the record." card>
          <ul className="-mx-5 -mb-5 divide-y border-t">
            {team.data.history.map((m) => (
              <li key={m.assignmentId} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-5 py-3 text-sm">
                <span>
                  <span className="font-medium">{m.fullName}</span>
                  <span className="text-muted-foreground"> · {RESPONSIBILITY_LABEL[m.responsibility]}</span>
                  {m.endReason && <span className="block text-xs text-muted-foreground">Ended: {m.endReason}</span>}
                </span>
                <span className="text-xs whitespace-nowrap text-muted-foreground tabular">
                  {formatDate(m.startedAt)} – {formatDate(m.endedAt)}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}

function MemberRow({
  member: m,
  canManage,
  onEnd,
}: {
  member: CareTeamMember;
  canManage: boolean;
  onEnd: (reason: string) => Promise<void>;
}) {
  return (
    <li className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-3">
        <UserAvatar name={m.fullName} />
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-medium">
            {m.fullName}
            <Tag tone={m.responsibility === 'PRIMARY_CLINICIAN' ? 'primary' : 'neutral'}>{RESPONSIBILITY_LABEL[m.responsibility]}</Tag>
          </p>
          <p className="text-xs text-muted-foreground">
            Since {formatDate(m.startedAt)}
            {canManage && m.assignmentReason && <> · {m.assignmentReason}</>}
          </p>
        </div>
      </div>
      {canManage && (
        <ReasonDialog
          trigger={
            <Button size="sm" variant="ghost-danger" className="self-start sm:self-auto">
              End
            </Button>
          }
          title={`End ${m.fullName}'s assignment`}
          description="Their access to this patient's records ends immediately. The assignment stays in the history."
          confirmLabel="End assignment"
          destructive
          onConfirm={onEnd}
        />
      )}
    </li>
  );
}

interface AssignForm {
  memberUserId: string;
  responsibility: Responsibility | '';
  reason: string;
}
const schema = Joi.object<AssignForm>({
  memberUserId: Joi.string().required().messages({ 'string.empty': 'Choose a team member' }),
  responsibility: Joi.string()
    .valid('PRIMARY_CLINICIAN', 'CLINICIAN', 'CARE_COORDINATOR')
    .required()
    .messages({ 'any.only': 'Choose a responsibility', 'string.empty': 'Choose a responsibility' }),
  reason: Joi.string()
    .trim()
    .min(3)
    .max(500)
    .required()
    .messages({ 'string.empty': 'Give a reason', 'string.min': 'Give a reason' }),
});

const RESPONSIBILITY_HELP: Record<Responsibility, string> = {
  PRIMARY_CLINICIAN: 'Leads clinical care and care plans.',
  CLINICIAN: 'Supports clinical care.',
  CARE_COORDINATOR: 'Coordinates care and onboarding.',
};

function AssignDialog({
  patientId,
  organizationId,
  currentMemberIds,
  onAssigned,
}: {
  patientId: string;
  organizationId: string;
  currentMemberIds: string[];
  onAssigned: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [serverError, setServerError] = useState<string>();
  const searchId = useId();
  // Eligible staff come from the authorized, organization-scoped staff endpoint; it is fetched only when the dialog opens.
  const staff = useStaff(open ? organizationId : undefined);
  const { control, register, handleSubmit, formState, reset, setValue } = useForm<AssignForm>({
    resolver: joiResolver(schema),
    defaultValues: { memberUserId: '', responsibility: '', reason: '' },
  });
  const memberUserId = useWatch({ control, name: 'memberUserId' });
  const member = staff.data?.find((s) => s.userId === memberUserId);
  const options: Responsibility[] =
    member?.role === 'COORDINATOR' ? ['CARE_COORDINATOR'] : member ? ['PRIMARY_CLINICIAN', 'CLINICIAN'] : [];
  const q = query.trim().toLowerCase();
  const visible = (staff.data ?? []).filter((s) => !q || s.fullName.toLowerCase().includes(q));

  const submit = handleSubmit(async (v) => {
    setServerError(undefined);
    try {
      await careTeamService.assign(patientId, {
        memberUserId: v.memberUserId,
        responsibility: v.responsibility as Responsibility,
        reason: v.reason.trim(),
      });
      toast.success('Care team member assigned');
      reset();
      setQuery('');
      setOpen(false);
      onAssigned();
    } catch (e) {
      setServerError(errorMessage(e));
    }
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) {
          reset();
          setQuery('');
          setServerError(undefined);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm">
          <UserPlus aria-hidden /> Assign
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg" onInteractOutside={(e) => formState.isDirty && e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Assign a care team member</DialogTitle>
          <DialogDescription>Assignment grants this person access to the patient's records according to their role.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="grid gap-5">
          <FormError message={serverError} />
          <FormField label="Team member" error={formState.errors.memberUserId?.message} required>
            {(a) => (
              <div className="grid gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle-foreground" aria-hidden />
                  <Input
                    id={searchId}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search by name"
                    aria-label="Search staff by name"
                    className="pl-9"
                    autoComplete="off"
                  />
                </div>
                <Controller
                  control={control}
                  name="memberUserId"
                  render={({ field }) => (
                    <div
                      role="radiogroup"
                      id={a.id}
                      aria-invalid={a['aria-invalid']}
                      aria-describedby={a['aria-describedby']}
                      aria-label="Team member"
                      className="max-h-56 overflow-y-auto rounded-lg border"
                    >
                      {staff.error ? (
                        <div className="p-3">
                          <ErrorState error={staff.error} onRetry={() => staff.refresh()} compact />
                        </div>
                      ) : staff.loading && !staff.data ? (
                        <p className="p-3 text-sm text-muted-foreground">Loading staff…</p>
                      ) : visible.length === 0 ? (
                        <p className="p-3 text-sm text-muted-foreground">{q ? 'No staff match your search.' : 'No eligible staff in this organization.'}</p>
                      ) : (
                        visible.map((s) => {
                          const already = currentMemberIds.includes(s.userId);
                          return (
                            <label
                              key={`${s.userId}-${s.role}`}
                              className={cn(
                                'flex cursor-pointer items-center gap-3 border-b px-3 py-2.5 text-sm last:border-0 hover:bg-surface-muted/60 has-[:checked]:bg-primary-soft/60 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-inset',
                                already && 'cursor-not-allowed opacity-60',
                              )}
                            >
                              <input
                                type="radio"
                                name="memberUserId"
                                value={s.userId}
                                checked={field.value === s.userId}
                                disabled={already}
                                onChange={() => {
                                  field.onChange(s.userId);
                                  setValue('responsibility', s.role === 'COORDINATOR' ? 'CARE_COORDINATOR' : '', { shouldDirty: true });
                                }}
                                className="size-4 accent-[var(--primary)]"
                              />
                              <UserAvatar name={s.fullName} size="sm" />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate font-medium">{s.fullName}</span>
                                <span className="block text-xs text-muted-foreground">
                                  {s.role === 'CLINICIAN' ? 'Clinician' : 'Care coordinator'}
                                </span>
                              </span>
                              {already && <Tag>On team</Tag>}
                            </label>
                          );
                        })
                      )}
                    </div>
                  )}
                />
              </div>
            )}
          </FormField>
          <FormField label="Responsibility" error={formState.errors.responsibility?.message} required>
            {(a) => (
              <Controller
                control={control}
                name="responsibility"
                render={({ field }) =>
                  options.length === 0 ? (
                    <p id={a.id} className="text-sm text-muted-foreground">
                      Choose a team member first.
                    </p>
                  ) : (
                    <div role="radiogroup" id={a.id} aria-label="Responsibility" className="grid gap-2 sm:grid-cols-2">
                      {options.map((o) => (
                        <label
                          key={o}
                          className="flex cursor-pointer gap-2.5 rounded-lg border p-3 text-sm hover:border-border-strong has-[:checked]:border-primary has-[:checked]:bg-primary-soft/60 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
                        >
                          <input
                            type="radio"
                            name="responsibility"
                            value={o}
                            checked={field.value === o}
                            onChange={() => field.onChange(o)}
                            className="mt-0.5 size-4 accent-[var(--primary)]"
                          />
                          <span>
                            <span className="block font-medium">{RESPONSIBILITY_LABEL[o]}</span>
                            <span className="block text-xs text-muted-foreground">{RESPONSIBILITY_HELP[o]}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  )
                }
              />
            )}
          </FormField>
          <FormField
            label="Reason"
            error={formState.errors.reason?.message}
            description="Recorded with the assignment and in the audit log."
            required
          >
            {(a) => <Textarea rows={3} maxLength={500} {...a} {...register('reason')} />}
          </FormField>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={formState.isSubmitting}>
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" loading={formState.isSubmitting}>
              Assign
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
