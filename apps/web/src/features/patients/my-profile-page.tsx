import { joiResolver } from '@hookform/resolvers/joi';
import Joi from 'joi';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/page-header';
import { DetailSkeleton, ErrorState } from '@/components/feedback/page-states';
import { FormError } from '@/components/feedback/form-error';
import { FormField } from '@/components/forms/form-field';
import { Button } from '@/components/ui/button';
import { Section } from '@/components/common/section';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useMyPatientProfile } from '@/hooks/use-patients';
import { COMMUNICATION_LABEL, LANGUAGE_LABEL } from '@/lib/labels';
import { errorMessage } from '@/services/api-error';
import { patientService } from '@/services/patient.service';
import type { PatientProfile } from '@/types/patients';
import { DemographicsCard } from './demographics-card';

export function MyProfilePage() {
  const profile = useMyPatientProfile();
  if (profile.loading && !profile.data) return <DetailSkeleton label="Loading your profile" />;
  if (profile.error) return <ErrorState error={profile.error} onRetry={() => profile.refresh()} />;
  return (
    <>
      <PageHeader title="My profile" description="Your details as held by your care organization." />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <DemographicsCard profile={profile.data!} audience="patient" />
        <EditableDetails profile={profile.data!} onSaved={(p) => profile.setData(() => p)} />
      </div>
    </>
  );
}

interface EditForm {
  phone: string;
  preferredLanguage: string;
  communicationPreference: 'EMAIL' | 'PHONE' | 'SMS' | '';
}
const schema = Joi.object<EditForm>({
  phone: Joi.string()
    .pattern(/^\+[1-9]\d{6,14}$/)
    .allow('')
    .messages({ 'string.pattern.base': 'Use international format, e.g. +15550100123' }),
  preferredLanguage: Joi.string().allow(''),
  communicationPreference: Joi.string().valid('', 'EMAIL', 'PHONE', 'SMS'),
});

/** Only the explicitly editable fields; name and date of birth changes go through the care team. */
function EditableDetails({ profile, onSaved }: { profile: PatientProfile; onSaved: (p: PatientProfile) => void }) {
  const [serverError, setServerError] = useState<string>();
  const fhirEditable = profile.fhir.status === 'SYNCED';
  const { register, control, handleSubmit, formState, reset } = useForm<EditForm>({
    resolver: joiResolver(schema),
    defaultValues: {
      phone: profile.demographics?.phone ?? '',
      preferredLanguage: profile.demographics?.preferredLanguage ?? '',
      communicationPreference: profile.communicationPreference ?? '',
    },
  });
  const submit = handleSubmit(async (v) => {
    setServerError(undefined);
    const patch: Parameters<typeof patientService.updateMe>[0] = {};
    if (fhirEditable && v.phone && v.phone !== profile.demographics?.phone) patch.phone = v.phone;
    if (fhirEditable && v.preferredLanguage && v.preferredLanguage !== profile.demographics?.preferredLanguage)
      patch.preferredLanguage = v.preferredLanguage;
    if (v.communicationPreference && v.communicationPreference !== profile.communicationPreference)
      patch.communicationPreference = v.communicationPreference;
    if (Object.keys(patch).length === 0) return void toast.info('No changes to save');
    try {
      const updated = await patientService.updateMe(patch);
      onSaved(updated);
      reset({
        phone: updated.demographics?.phone ?? '',
        preferredLanguage: updated.demographics?.preferredLanguage ?? '',
        communicationPreference: updated.communicationPreference ?? '',
      });
      toast.success('Profile updated');
    } catch (e) {
      setServerError(errorMessage(e));
    }
  });
  return (
    <Section
      title="Contact & preferences"
      description="To change your name or date of birth, contact your care team."
      card
    >
        <form onSubmit={submit} noValidate className="grid gap-4">
          <FormError message={serverError} />
          <FormField
            label="Mobile phone"
            error={formState.errors.phone?.message}
            description={
              fhirEditable ? 'International format, e.g. +15550100123' : 'You can change this once your health record is set up.'
            }
          >
            {(a) => <Input type="tel" autoComplete="tel" disabled={!fhirEditable} {...a} {...register('phone')} />}
          </FormField>
          <FormField label="Preferred language">
            {(a) => (
              <Controller
                control={control}
                name="preferredLanguage"
                render={({ field }) => (
                  <Select value={field.value || undefined} onValueChange={field.onChange} disabled={!fhirEditable}>
                    <SelectTrigger id={a.id} className="w-full">
                      <SelectValue placeholder="Choose" />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(LANGUAGE_LABEL).map(([code, label]) => (
                        <SelectItem key={code} value={code}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            )}
          </FormField>
          <FormField label="Contact preference">
            {(a) => (
              <Controller
                control={control}
                name="communicationPreference"
                render={({ field }) => (
                  <Select value={field.value || undefined} onValueChange={field.onChange}>
                    <SelectTrigger id={a.id} className="w-full">
                      <SelectValue placeholder="Choose" />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(COMMUNICATION_LABEL).map(([code, label]) => (
                        <SelectItem key={code} value={code}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            )}
          </FormField>
          <Button type="submit" className="justify-self-start" loading={formState.isSubmitting} disabled={!formState.isDirty}>
            Save changes
          </Button>
        </form>
    </Section>
  );
}
