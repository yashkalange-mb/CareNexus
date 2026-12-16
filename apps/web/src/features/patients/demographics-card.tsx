import { AlertTriangle } from 'lucide-react';
import { StatusBadge } from '@/components/common/status-badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatPlainDate } from '@/lib/format';
import { COMMUNICATION_LABEL, LANGUAGE_LABEL } from '@/lib/labels';
import type { PatientProfile } from '@/types/patients';

const FHIR_NOTE: Record<PatientProfile['fhir']['status'], string> = {
  SYNCED: 'From the patient’s FHIR record (Medplum).',
  PENDING: 'The FHIR record is being created; showing the details submitted during onboarding.',
  NOT_CREATED: 'Showing the details submitted during onboarding.',
  FAILED: 'The FHIR record could not be created yet; showing the details submitted during onboarding.',
  UNAVAILABLE: 'The clinical data service is unavailable, so demographics cannot be shown right now.',
};

export function DemographicsCard({ profile }: { profile: PatientProfile }) {
  const d = profile.demographics;
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>Personal details</CardTitle>
          <StatusBadge
            status={
              profile.fhir.status === 'UNAVAILABLE'
                ? 'FAILED'
                : profile.fhir.status === 'NOT_CREATED'
                  ? 'PENDING'
                  : profile.fhir.status
            }
          />
        </div>
        <CardDescription>{FHIR_NOTE[profile.fhir.status]}</CardDescription>
      </CardHeader>
      <CardContent>
        {(profile.fhir.status === 'UNAVAILABLE' || profile.fhir.status === 'FAILED') && (
          <Alert className="mb-4">
            <AlertTriangle aria-hidden />
            <AlertDescription>Integration status: {profile.fhir.errorClass ?? 'unknown'}.</AlertDescription>
          </Alert>
        )}
        {d ? (
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            <Item label="Name" value={[d.givenName, d.familyName].filter(Boolean).join(' ')} />
            <Item label="Date of birth" value={d.birthDate ? formatPlainDate(d.birthDate) : undefined} />
            <Item label="Administrative gender" value={d.administrativeGender} />
            <Item label="Email" value={d.email ?? profile.email} />
            <Item label="Mobile phone" value={d.phone} />
            <Item
              label="Preferred language"
              value={d.preferredLanguage ? (LANGUAGE_LABEL[d.preferredLanguage] ?? d.preferredLanguage) : undefined}
            />
            <Item
              label="Contact preference"
              value={profile.communicationPreference ? COMMUNICATION_LABEL[profile.communicationPreference] : undefined}
            />
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">No details available.</p>
        )}
      </CardContent>
    </Card>
  );
}

function Item({ label, value }: { label: string; value?: string }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value || '—'}</dd>
    </div>
  );
}
