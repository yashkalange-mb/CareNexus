import { Building2, MailOpen, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/app/providers/auth-context';
import { PageHeader } from '@/components/common/page-header';
import { firstName } from '@/lib/format';

/** Shown to verified accounts without any organization membership (e.g. after public registration). */
export function NoAccessPage() {
  const { user } = useAuth();
  const name = firstName(user?.fullName);
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title={name ? `Welcome, ${name}` : 'Welcome'}
        description="Your account is active. Access to patient or staff features comes from a care organization."
      />
      <div className="rounded-xl border bg-card p-6 shadow-xs sm:p-8">
        <span className="flex size-11 items-center justify-center rounded-full bg-primary-soft text-primary-soft-foreground" aria-hidden>
          <Building2 className="size-5" />
        </span>
        <h2 className="type-section mt-4">You're not connected to a care organization yet</h2>
        <ul className="mt-5 grid gap-4">
          <li className="flex gap-3">
            <MailOpen className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">Patients:</span> if your provider sent you an invitation,
              open the link in that email. It connects this account to your care team.
            </p>
          </li>
          <li className="flex gap-3">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">Staff:</span> ask your organization's administrator to
              grant you a role. Sign out and back in once it has been granted.
            </p>
          </li>
        </ul>
      </div>
    </div>
  );
}
