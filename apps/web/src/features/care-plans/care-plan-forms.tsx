import { joiResolver } from '@hookform/resolvers/joi';
import Joi from 'joi';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { requiredText } from '@/lib/validation';
import { errorMessage } from '@/services/api-error';
import { carePlanService } from '@/services/care-plan.service';
import type { CarePlanDetail } from '@/types/care-plans';

const optionalDate = Joi.string()
  .pattern(/^\d{4}-\d{2}-\d{2}$/)
  .allow('');

function useDialogForm() {
  const [open, setOpen] = useState(false);
  const [serverError, setServerError] = useState<string>();
  return { open, setOpen, serverError, setServerError };
}

interface PlanForm {
  title: string;
  description: string;
  periodStart: string;
  periodEnd: string;
}
const planSchema = Joi.object<PlanForm>({
  title: requiredText('a title', 200),
  description: Joi.string().max(2000).allow(''),
  periodStart: optionalDate,
  periodEnd: optionalDate
    .custom((v: string, h) => {
      const start = h.state.ancestors[0].periodStart as string;
      return v && start && v < start ? h.error('any.invalid') : v;
    })
    .messages({ 'any.invalid': 'End date must be after the start date' }),
});

export function CreateCarePlanDialog({
  patientProfileId,
  onCreated,
}: {
  patientProfileId: string;
  onCreated: (plan: CarePlanDetail) => void;
}) {
  const d = useDialogForm();
  const { register, handleSubmit, formState, reset } = useForm<PlanForm>({
    resolver: joiResolver(planSchema),
    defaultValues: { title: '', description: '', periodStart: '', periodEnd: '' },
  });
  const submit = handleSubmit(async (v) => {
    d.setServerError(undefined);
    try {
      const plan = await carePlanService.create({
        patientProfileId,
        title: v.title.trim(),
        description: v.description.trim() || undefined,
        periodStart: v.periodStart || undefined,
        periodEnd: v.periodEnd || undefined,
      });
      toast.success('Draft care plan created');
      reset();
      d.setOpen(false);
      onCreated(plan);
    } catch (e) {
      d.setServerError(errorMessage(e));
    }
  });
  return (
    <Dialog open={d.open} onOpenChange={d.setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus aria-hidden /> New care plan
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New care plan</DialogTitle>
          <DialogDescription>The plan starts as a draft; the patient sees it once you activate it.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="grid gap-4">
          <FormError message={d.serverError} />
          <FormField label="Title" error={formState.errors.title?.message} required>
            {(a) => <Input maxLength={200} {...a} {...register('title')} />}
          </FormField>
          <FormField label="Description" error={formState.errors.description?.message}>
            {(a) => <Textarea rows={4} maxLength={2000} {...a} {...register('description')} />}
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Start date" error={formState.errors.periodStart?.message}>
              {(a) => <Input type="date" {...a} {...register('periodStart')} />}
            </FormField>
            <FormField label="End date" error={formState.errors.periodEnd?.message}>
              {(a) => <Input type="date" {...a} {...register('periodEnd')} />}
            </FormField>
          </div>
          <Button type="submit" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? 'Creating…' : 'Create draft'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface GoalForm {
  description: string;
  targetDate: string;
  priority: 'high' | 'medium' | 'low';
}
const goalSchema = Joi.object<GoalForm>({
  description: requiredText('a goal', 500),
  targetDate: optionalDate,
  priority: Joi.string().valid('high', 'medium', 'low').required(),
});

export function AddGoalDialog({ planId, onAdded }: { planId: string; onAdded: () => void }) {
  const d = useDialogForm();
  const { register, control, handleSubmit, formState, reset } = useForm<GoalForm>({
    resolver: joiResolver(goalSchema),
    defaultValues: { description: '', targetDate: '', priority: 'medium' },
  });
  const submit = handleSubmit(async (v) => {
    d.setServerError(undefined);
    try {
      await carePlanService.addGoal(planId, {
        description: v.description.trim(),
        targetDate: v.targetDate || undefined,
        priority: v.priority,
      });
      toast.success('Goal added');
      reset();
      d.setOpen(false);
      onAdded();
    } catch (e) {
      d.setServerError(errorMessage(e));
    }
  });
  return (
    <Dialog open={d.open} onOpenChange={d.setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Plus aria-hidden /> Add goal
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a goal</DialogTitle>
          <DialogDescription>Describe an outcome the patient is working towards.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="grid gap-4">
          <FormError message={d.serverError} />
          <FormField label="Goal" error={formState.errors.description?.message} required>
            {(a) => <Textarea rows={3} maxLength={500} {...a} {...register('description')} />}
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Target date" error={formState.errors.targetDate?.message}>
              {(a) => <Input type="date" {...a} {...register('targetDate')} />}
            </FormField>
            <FormField label="Priority">
              {(a) => (
                <Controller
                  control={control}
                  name="priority"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id={a.id} className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="high">High</SelectItem>
                        <SelectItem value="medium">Medium</SelectItem>
                        <SelectItem value="low">Low</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              )}
            </FormField>
          </div>
          <Button type="submit" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? 'Adding…' : 'Add goal'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface TaskForm {
  description: string;
  dueDate: string;
  priority: 'routine' | 'urgent';
  owner: 'PATIENT' | 'CARE_TEAM';
}
const taskSchema = Joi.object<TaskForm>({
  description: requiredText('a task', 500),
  dueDate: optionalDate,
  priority: Joi.string().valid('routine', 'urgent').required(),
  owner: Joi.string().valid('PATIENT', 'CARE_TEAM').required(),
});

export function AddTaskDialog({ planId, onAdded }: { planId: string; onAdded: () => void }) {
  const d = useDialogForm();
  const { register, control, handleSubmit, formState, reset } = useForm<TaskForm>({
    resolver: joiResolver(taskSchema),
    defaultValues: { description: '', dueDate: '', priority: 'routine', owner: 'PATIENT' },
  });
  const submit = handleSubmit(async (v) => {
    d.setServerError(undefined);
    try {
      await carePlanService.addTask(planId, {
        description: v.description.trim(),
        dueDate: v.dueDate || undefined,
        priority: v.priority,
        owner: v.owner,
      });
      toast.success('Task added');
      reset();
      d.setOpen(false);
      onAdded();
    } catch (e) {
      d.setServerError(errorMessage(e));
    }
  });
  return (
    <Dialog open={d.open} onOpenChange={d.setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Plus aria-hidden /> Add task
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a task</DialogTitle>
          <DialogDescription>
            Patient tasks appear in the patient's task list once the plan is active.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="grid gap-4">
          <FormError message={d.serverError} />
          <FormField label="Task" error={formState.errors.description?.message} required>
            {(a) => <Textarea rows={3} maxLength={500} {...a} {...register('description')} />}
          </FormField>
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Due date" error={formState.errors.dueDate?.message}>
              {(a) => <Input type="date" {...a} {...register('dueDate')} />}
            </FormField>
            <FormField label="Priority">
              {(a) => (
                <Controller
                  control={control}
                  name="priority"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id={a.id} className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="routine">Routine</SelectItem>
                        <SelectItem value="urgent">Urgent</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              )}
            </FormField>
            <FormField label="Assigned to">
              {(a) => (
                <Controller
                  control={control}
                  name="owner"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id={a.id} className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="PATIENT">Patient</SelectItem>
                        <SelectItem value="CARE_TEAM">Care team</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              )}
            </FormField>
          </div>
          <Button type="submit" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? 'Adding…' : 'Add task'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
