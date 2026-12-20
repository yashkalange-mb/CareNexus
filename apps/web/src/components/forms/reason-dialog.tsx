import { useId, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

interface ReasonDialogProps {
  trigger: ReactNode;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  /** When true the reason may be empty. */
  optional?: boolean;
  destructive?: boolean;
  /** Help text under the field. */
  hint?: string;
  /** Extra content above the field (e.g. consequences). */
  children?: ReactNode;
  onConfirm: (reason: string) => Promise<void>;
}

/** Confirmation for sensitive actions that records a reason (stored with the decision and audited). */
export function ReasonDialog({
  trigger,
  title,
  description,
  confirmLabel,
  optional,
  destructive,
  hint,
  children,
  onConfirm,
}: ReasonDialogProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const tooShort = !optional && reason.trim().length < 3;
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (busy) return;
        setOpen(o);
        if (!o) setReason('');
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
        <div className="grid gap-1.5">
          <Label htmlFor={id}>
            {optional ? 'Note (optional)' : 'Reason'}
            {!optional && (
              <span className="text-destructive" aria-hidden>
                *
              </span>
            )}
          </Label>
          <Textarea
            id={id}
            value={reason}
            maxLength={1000}
            onChange={(e) => setReason(e.target.value)}
            rows={4}
            aria-describedby={`${id}-hint`}
          />
          <p id={`${id}-hint`} className="text-xs text-muted-foreground">
            {hint ??
              (optional
                ? 'Recorded in the history.'
                : 'At least 3 characters. Visible to the patient where relevant; recorded in the history.')}
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant={destructive ? 'destructive' : 'default'}
            disabled={tooShort}
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm(reason.trim());
                setOpen(false);
                setReason('');
              } finally {
                setBusy(false);
              }
            }}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
