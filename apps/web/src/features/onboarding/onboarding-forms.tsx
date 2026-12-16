import { joiResolver } from '@hookform/resolvers/joi';
import Joi from 'joi';
import { Controller, useForm } from 'react-hook-form';
import { FormField } from '@/components/forms/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { requiredText } from '@/lib/validation';
import type { OnboardingDraft } from '@/types/onboarding';

const today = () => new Date().toISOString().slice(0, 10);

export interface PersonalForm {
  givenName: string;
  familyName: string;
  birthDate: string;
  administrativeGender: '' | 'male' | 'female' | 'other' | 'unknown';
}
const personalSchema = Joi.object<PersonalForm>({
  givenName: requiredText('your given name'),
  familyName: requiredText('your family name'),
  birthDate: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .required()
    .custom((v: string, h) => (v > today() || v < '1900-01-01' ? h.error('any.invalid') : v))
    .messages({
      'string.empty': 'Enter your date of birth',
      'any.invalid': 'Enter a valid date of birth',
      'string.pattern.base': 'Enter a valid date of birth',
    }),
  administrativeGender: Joi.string().valid('', 'male', 'female', 'other', 'unknown'),
});

export function PersonalInfoForm({
  draft,
  onSave,
  saving,
}: {
  draft: OnboardingDraft | null;
  onSave: (patch: OnboardingDraft) => Promise<void>;
  saving: boolean;
}) {
  const { register, control, handleSubmit, formState } = useForm<PersonalForm>({
    resolver: joiResolver(personalSchema),
    defaultValues: {
      givenName: draft?.givenName ?? '',
      familyName: draft?.familyName ?? '',
      birthDate: draft?.birthDate ?? '',
      administrativeGender: draft?.administrativeGender ?? '',
    },
  });
  return (
    <form
      noValidate
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={handleSubmit(({ administrativeGender, ...rest }) =>
        onSave({ ...rest, ...(administrativeGender ? { administrativeGender } : {}) }),
      )}
    >
      <FormField label="Given name" error={formState.errors.givenName?.message} required>
        {(a) => <Input autoComplete="given-name" {...a} {...register('givenName')} />}
      </FormField>
      <FormField label="Family name" error={formState.errors.familyName?.message} required>
        {(a) => <Input autoComplete="family-name" {...a} {...register('familyName')} />}
      </FormField>
      <FormField label="Date of birth" error={formState.errors.birthDate?.message} required>
        {(a) => <Input type="date" autoComplete="bday" max={today()} {...a} {...register('birthDate')} />}
      </FormField>
      <FormField label="Administrative gender" description="Optional. Used only for your medical record.">
        {(a) => (
          <Controller
            control={control}
            name="administrativeGender"
            render={({ field }) => (
              <Select value={field.value || undefined} onValueChange={field.onChange}>
                <SelectTrigger id={a.id} className="w-full">
                  <SelectValue placeholder="Prefer not to say" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="female">Female</SelectItem>
                  <SelectItem value="male">Male</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                  <SelectItem value="unknown">Unknown</SelectItem>
                </SelectContent>
              </Select>
            )}
          />
        )}
      </FormField>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Save and continue'}
        </Button>
      </div>
    </form>
  );
}

export interface ContactForm {
  phone: string;
  preferredLanguage: string;
  communicationPreference: 'EMAIL' | 'PHONE' | 'SMS' | '';
}
const contactSchema = Joi.object<ContactForm>({
  phone: Joi.string()
    .pattern(/^\+[1-9]\d{6,14}$/)
    .required()
    .messages({
      'string.empty': 'Enter your phone number',
      'string.pattern.base': 'Use international format, e.g. +15550100123',
    }),
  preferredLanguage: Joi.string()
    .required()
    .messages({ 'string.empty': 'Choose a language', 'any.required': 'Choose a language' }),
  communicationPreference: Joi.string()
    .valid('EMAIL', 'PHONE', 'SMS')
    .required()
    .messages({ 'any.only': 'Choose how we should contact you' }),
});

const LANGUAGES = [
  ['en', 'English'],
  ['es', 'Spanish'],
  ['fr', 'French'],
  ['de', 'German'],
  ['hi', 'Hindi'],
  ['mr', 'Marathi'],
  ['zh', 'Chinese'],
] as const;

export function ContactForm({
  draft,
  onSave,
  onBack,
  saving,
}: {
  draft: OnboardingDraft | null;
  onSave: (patch: OnboardingDraft) => Promise<void>;
  onBack: () => void;
  saving: boolean;
}) {
  const { register, control, handleSubmit, formState } = useForm<ContactForm>({
    resolver: joiResolver(contactSchema),
    defaultValues: {
      phone: draft?.phone ?? '',
      preferredLanguage: draft?.preferredLanguage ?? '',
      communicationPreference: draft?.communicationPreference ?? '',
    },
  });
  return (
    <form
      noValidate
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={handleSubmit((v) => onSave({ ...v, communicationPreference: v.communicationPreference || undefined }))}
    >
      <FormField
        label="Mobile phone"
        error={formState.errors.phone?.message}
        description="International format, e.g. +15550100123."
        required
      >
        {(a) => <Input type="tel" autoComplete="tel" {...a} {...register('phone')} />}
      </FormField>
      <FormField label="Preferred language" error={formState.errors.preferredLanguage?.message} required>
        {(a) => (
          <Controller
            control={control}
            name="preferredLanguage"
            render={({ field }) => (
              <Select value={field.value || undefined} onValueChange={field.onChange}>
                <SelectTrigger id={a.id} className="w-full" aria-invalid={a['aria-invalid']}>
                  <SelectValue placeholder="Choose a language" />
                </SelectTrigger>
                <SelectContent>
                  {LANGUAGES.map(([code, label]) => (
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
      <FormField
        label="How should your care team contact you?"
        error={formState.errors.communicationPreference?.message}
        required
        className="sm:col-span-2"
      >
        {(a) => (
          <Controller
            control={control}
            name="communicationPreference"
            render={({ field }) => (
              <div role="radiogroup" id={a.id} aria-label="Contact preference" className="flex flex-wrap gap-2">
                {(['EMAIL', 'PHONE', 'SMS'] as const).map((v) => (
                  <Button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={field.value === v}
                    variant={field.value === v ? 'default' : 'outline'}
                    onClick={() => field.onChange(v)}
                  >
                    {v === 'EMAIL' ? 'Email' : v === 'PHONE' ? 'Phone call' : 'Text message'}
                  </Button>
                ))}
              </div>
            )}
          />
        )}
      </FormField>
      <div className="flex gap-2 sm:col-span-2">
        <Button type="button" variant="outline" onClick={onBack}>
          Back
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Save and continue'}
        </Button>
      </div>
    </form>
  );
}
