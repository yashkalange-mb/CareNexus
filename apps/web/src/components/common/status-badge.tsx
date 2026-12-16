import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

const TONE_CLASS: Record<Tone, string> = {
  neutral: 'bg-muted text-muted-foreground border-transparent',
  info: 'bg-accent text-accent-foreground border-transparent',
  success: 'bg-success/12 text-success border-success/30',
  warning: 'bg-warning/15 text-foreground border-warning/40',
  danger: 'bg-destructive/10 text-destructive border-destructive/30',
};

const LABELS: Record<string, [string, Tone]> = {
  INVITED: ['Invited', 'neutral'],
  EMAIL_PENDING: ['Email pending', 'neutral'],
  EMAIL_VERIFIED: ['Email verified', 'info'],
  INFORMATION_PENDING: ['Awaiting information', 'warning'],
  IDENTITY_REVIEW_PENDING: ['Awaiting review', 'info'],
  CONSENT_PENDING: ['Consent pending', 'warning'],
  READY_FOR_ACTIVATION: ['Ready for activation', 'info'],
  ACTIVE: ['Active', 'success'],
  REJECTED: ['Rejected', 'danger'],
  CANCELLED: ['Cancelled', 'neutral'],
  PENDING: ['Pending', 'neutral'],
  ACCEPTED: ['Accepted', 'success'],
  DECLINED: ['Declined', 'danger'],
  WITHDRAWN: ['Withdrawn', 'warning'],
  NOT_DECIDED: ['Not decided', 'neutral'],
  RECONSENT_REQUIRED: ['Re-consent needed', 'warning'],
  EXPIRED: ['Expired', 'neutral'],
  REVOKED: ['Revoked', 'neutral'],
  SUPERSEDED: ['Superseded', 'neutral'],
  SENT: ['Sent', 'success'],
  FAILED: ['Failed', 'danger'],
  SYNCED: ['Synced', 'success'],
  DISABLED: ['Disabled', 'danger'],
  PENDING_VERIFICATION: ['Unverified', 'neutral'],
  ONBOARDING: ['Onboarding', 'info'],
  INACTIVE: ['Inactive', 'neutral'],
};

/** Consistent, readable status pill. Unknown codes fall back to a neutral humanised label. */
export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const [label, tone] = LABELS[status] ?? [status.toLowerCase().replace(/_/g, ' '), 'neutral' as Tone];
  return (
    <Badge variant="outline" className={cn('font-medium', TONE_CLASS[tone], className)}>
      {label}
    </Badge>
  );
}
