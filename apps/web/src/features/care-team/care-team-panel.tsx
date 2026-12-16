import { joiResolver } from '@hookform/resolvers/joi';
import Joi from 'joi';
import { UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { DataTable } from '@/components/data/data-table';
import { FormError } from '@/components/feedback/form-error';
import { FormField } from '@/components/forms/form-field';
import { ReasonDialog } from '@/components/forms/reason-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useCareTeam, useStaff } from '@/hooks/use-patients';
import { formatDate } from '@/lib/format';
import { RESPONSIBILITY_LABEL } from '@/lib/labels';
import { errorMessage } from '@/services/api-error';
import { careTeamService } from '@/services/patient.service';
import type { Responsibility } from '@/types/patients';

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
  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle>Current care team</CardTitle>
          {canManage && (
            <AssignDialog patientId={patientId} organizationId={organizationId} onAssigned={() => team.refresh(true)} />
          )}
        </CardHeader>
        <CardContent>
          <DataTable
            caption="Current care team"
            columns={[
              { header: 'Member', cell: (m) => <span className="font-medium">{m.fullName}</span> },
              { header: 'Responsibility', cell: (m) => RESPONSIBILITY_LABEL[m.responsibility] },
              { header: 'Since', cell: (m) => formatDate(m.startedAt), className: 'hidden sm:table-cell' },
              ...(canManage
                ? [
                    {
                      header: 'Reason',
                      cell: (m: { assignmentReason: string }) => (
                        <span className="text-muted-foreground">{m.assignmentReason}</span>
                      ),
                      className: 'hidden lg:table-cell',
                    },
                    {
                      header: 'Actions',
                      cell: (m: { assignmentId: string; fullName: string }) => (
                        <ReasonDialog
                          trigger={
                            <Button size="sm" variant="ghost">
                              End
                            </Button>
                          }
                          title={`End ${m.fullName}'s assignment`}
                          description="Their access to this patient's records ends immediately. The assignment stays in the history."
                          confirmLabel="End assignment"
                          destructive
                          onConfirm={async (reason) => {
                            try {
                              await careTeamService.end(patientId, m.assignmentId, reason);
                              toast.success('Assignment ended');
                              team.refresh(true);
                            } catch (e) {
                              toast.error(errorMessage(e));
                            }
                          }}
                        />
                      ),
                    },
                  ]
                : []),
            ]}
            rows={team.data?.active}
            rowKey={(m) => m.assignmentId}
            loading={team.loading}
            error={team.error}
            onRetry={() => team.refresh()}
            emptyTitle="No care team assigned"
          />
        </CardContent>
      </Card>
      {canManage && team.data && team.data.history.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Assignment history</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-2 text-sm">
              {team.data.history.map((m) => (
                <li key={m.assignmentId} className="flex flex-wrap justify-between gap-2 border-b pb-2 last:border-0">
                  <span>
                    <span className="font-medium">{m.fullName}</span> · {RESPONSIBILITY_LABEL[m.responsibility]}
                  </span>
                  <span className="text-muted-foreground">
                    {formatDate(m.startedAt)} – {formatDate(m.endedAt)} · {m.endReason}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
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
    .messages({ 'any.only': 'Choose a responsibility' }),
  reason: Joi.string()
    .trim()
    .min(3)
    .max(500)
    .required()
    .messages({ 'string.empty': 'Give a reason', 'string.min': 'Give a reason' }),
});

function AssignDialog({
  patientId,
  organizationId,
  onAssigned,
}: {
  patientId: string;
  organizationId: string;
  onAssigned: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [serverError, setServerError] = useState<string>();
  const staff = useStaff(open ? organizationId : undefined);
  const { control, register, handleSubmit, formState, reset } = useForm<AssignForm>({
    resolver: joiResolver(schema),
    defaultValues: { memberUserId: '', responsibility: '', reason: '' },
  });
  const memberUserId = useWatch({ control, name: 'memberUserId' });
  const member = staff.data?.find((s) => s.userId === memberUserId);
  const options: Responsibility[] =
    member?.role === 'COORDINATOR' ? ['CARE_COORDINATOR'] : member ? ['PRIMARY_CLINICIAN', 'CLINICIAN'] : [];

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
      setOpen(false);
      onAssigned();
    } catch (e) {
      setServerError(errorMessage(e));
    }
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <UserPlus aria-hidden /> Assign
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Assign a care team member</DialogTitle>
          <DialogDescription>
            Assignment grants this person access to the patient's records according to their role.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="grid gap-4">
          <FormError message={serverError ?? staff.error?.message} />
          <FormField label="Team member" error={formState.errors.memberUserId?.message} required>
            {(a) => (
              <Controller
                control={control}
                name="memberUserId"
                render={({ field }) => (
                  <Select value={field.value || undefined} onValueChange={field.onChange} disabled={staff.loading}>
                    <SelectTrigger id={a.id} className="w-full">
                      <SelectValue
                        placeholder={staff.loading ? 'Loading staff…' : 'Choose a clinician or coordinator'}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {staff.data?.map((s) => (
                        <SelectItem key={`${s.userId}-${s.role}`} value={s.userId}>
                          {s.fullName} · {s.role === 'CLINICIAN' ? 'Clinician' : 'Coordinator'}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            )}
          </FormField>
          <FormField label="Responsibility" error={formState.errors.responsibility?.message} required>
            {(a) => (
              <Controller
                control={control}
                name="responsibility"
                render={({ field }) => (
                  <Select value={field.value || undefined} onValueChange={field.onChange} disabled={!member}>
                    <SelectTrigger id={a.id} className="w-full">
                      <SelectValue placeholder="Choose a responsibility" />
                    </SelectTrigger>
                    <SelectContent>
                      {options.map((o) => (
                        <SelectItem key={o} value={o}>
                          {RESPONSIBILITY_LABEL[o]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            )}
          </FormField>
          <FormField label="Reason" error={formState.errors.reason?.message} required>
            {(a) => <Textarea rows={3} maxLength={500} {...a} {...register('reason')} />}
          </FormField>
          <Button type="submit" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? 'Assigning…' : 'Assign'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
