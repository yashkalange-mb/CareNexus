import { Building2 } from 'lucide-react';
import { useAuth } from '@/app/providers/auth-context';
import { PageHeader } from '@/components/common/page-header';
import { Card, CardContent } from '@/components/ui/card';

/** Shown to verified accounts without any organization membership (e.g. after public registration). */
export function NoAccessPage() {
  const { user } = useAuth();
  return (
    <>
      <PageHeader title={`Welcome, ${user?.fullName ?? ''}`} />
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
          <Building2 className="size-10 text-muted-foreground" aria-hidden />
          <h2 className="text-lg font-medium">You're not connected to a care organization yet</h2>
          <p className="max-w-lg text-sm text-muted-foreground">
            Your account is active, but access to patient or staff features is granted by a care organization. If your
            provider sent you an invitation, open the link in that email. Staff members should ask their administrator
            to grant a role.
          </p>
        </CardContent>
      </Card>
    </>
  );
}
