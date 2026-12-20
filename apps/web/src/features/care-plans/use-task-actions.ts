import { useCallback } from 'react';
import { toast } from 'sonner';
import { notifyError } from '@/lib/errors';
import { carePlanService } from '@/services/care-plan.service';
import type { CareTask } from '@/types/care-plans';

type Setter = (update: (prev: CareTask[] | undefined) => CareTask[] | undefined) => void;

/**
 * Patient task mutations with optimistic-free local updates: the list is patched with the server's response, and on
 * failure the list is reloaded so it never shows a state the server rejected.
 */
export function usePatientTaskActions(setTasks: Setter, reload: () => void) {
  const apply = useCallback(
    (updated: CareTask) => setTasks((prev) => prev?.map((x) => (x.id === updated.id ? { ...x, ...updated } : x))),
    [setTasks],
  );
  const start = useCallback(
    async (task: CareTask) => {
      try {
        apply(await carePlanService.updateTask(task.id, { status: 'IN_PROGRESS' }));
        toast.success('Task started');
      } catch (e) {
        notifyError(e);
        reload();
      }
    },
    [apply, reload],
  );
  const complete = useCallback(
    async (task: CareTask) => {
      try {
        apply(await carePlanService.completeTask(task.id));
        toast.success('Nice work — task completed');
      } catch (e) {
        notifyError(e);
        reload();
      }
    },
    [apply, reload],
  );
  return { start, complete };
}
