import { CloudOff } from 'lucide-react';
import { DescriptionList } from '@/components/common/description-list';
import { Section } from '@/components/common/section';
import { StatusBadge } from '@/components/common/status-badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { formatPlainDate } from '@/lib/format';
import { COMMUNICATION_LABEL, errorClassLabel, GENDER_LABEL, LANGUAGE_LABEL } from '@/lib/labels';
import type { PatientProfile } from '@/types/patients';

type Audience = 'patient' | 'staff';

/** Where the details come from, in words for each audience. Patients don't need to know about FHIR. */
const SOURCE_NOTE: Record<Audience, Record<PatientProfile['fhir']['status'], string>> = {
  staff: {
    SYNCED: 'From the patient’s clinical record (FHIR Patient in Medplum).',
    PENDING: 'The clinical record is being created; showing the details submitted during onboarding.',
    NOT_CREATED: 'Showing the details submitted during onboarding. No clinical record exists yet.',
    FAILED: 'The clinical record could not be created yet; showing the details submitted during onboarding.',
    UNAVAILABLE: 'The clinical data service is unavailable, so the record’s details cannot be shown right now.',
  },
  patient: {
    SYNCED: 'As held in your health record with your care organization.',
    PENDING: 'Your health record is being set up. These are the details you submitted.',
    NOT_CREATED: 'These are the details you submitted during sign-up.',
    FAILED: 'Your health record is still being set up. These are the details you submitted.',
    UNAVAILABLE: 'Your health record is temporarily unavailable. Please try again later.',
  },
};

export function DemographicsCard({ profile, audience = 'staff' }: { profile: PatientProfile; audience?: Audience }) {
  const d = profile.demographics;
  const degraded = profile.fhir.status === 'UNAVAILABLE' || profile.fhir.status === 'FAILED';
  return (
    <Section
      title="Personal details"
      description={SOURCE_NOTE[audience][profile.fhir.status]}
      card
      actions={audience === 'staff' ? <StatusBadge domain="fhirSync" status={profile.fhir.status} size="sm" /> : undefined}
    >
      {degraded && audience === 'staff' && (
        <Alert variant="warning" className="mb-4">
          <CloudOff aria-hidden />
          <AlertTitle>Clinical record {profile.fhir.status === 'FAILED' ? 'not synchronized' : 'unavailable'}</AlertTitle>
          <AlertDescription>{errorClassLabel(profile.fhir.errorClass)}.</AlertDescription>
        </Alert>
      )}
      {d ? (
        <DescriptionList
          items={[
            { label: 'Name', value: [d.givenName, d.familyName].filter(Boolean).join(' ') },
            { label: 'Date of birth', value: d.birthDate ? formatPlainDate(d.birthDate) : undefined },
            {
              label: 'Administrative gender',
              value: d.administrativeGender ? (GENDER_LABEL[d.administrativeGender] ?? d.administrativeGender) : undefined,
            },
            { label: 'Email', value: d.email ?? profile.email },
            { label: 'Mobile phone', value: d.phone },
            {
              label: 'Preferred language',
              value: d.preferredLanguage ? (LANGUAGE_LABEL[d.preferredLanguage] ?? d.preferredLanguage) : undefined,
            },
            {
              label: 'Contact preference',
              value: profile.communicationPreference ? COMMUNICATION_LABEL[profile.communicationPreference] : undefined,
            },
          ]}
        />
      ) : (
        <p className="text-sm text-muted-foreground">
          {profile.fhir.status === 'UNAVAILABLE' ? 'Details can’t be shown right now.' : 'No details available yet.'}
        </p>
      )}
    </Section>
  );
}
