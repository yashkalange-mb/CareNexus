import { joiResolver } from '@hookform/resolvers/joi';
import Joi from 'joi';
import { FilePlus2 } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { useAuth } from '@/app/providers/auth-context';
import { PageHeader } from '@/components/common/page-header';
import { StatusBadge } from '@/components/common/status-badge';
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/page-states';
import { FormError } from '@/components/feedback/form-error';
import { FormField } from '@/components/forms/form-field';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useAsyncResource } from '@/hooks/use-async-resource';
import { formatDateTime } from '@/lib/format';
import { errorMessage } from '@/services/api-error';
import { consentService, type AdminConsentDocument } from '@/services/consent.service';

const TYPES = [
  ['TREATMENT', 'Treatment / care coordination'],
  ['PRIVACY_NOTICE', 'Privacy notice'],
  ['DATA_SHARING', 'Data sharing'],
  ['COMMUNICATIONS', 'Communications'],
] as const;

export function ConsentDocumentsPage() {
  const { activeMembership } = useAuth();
  const orgId = activeMembership?.organizationId;
  const docs = useAsyncResource(`admin:consent:${orgId}`, (s) => consentService.adminList(orgId!, s), {
    enabled: Boolean(orgId),
  });
  const reload = () => docs.refresh(true);
  return (
    <>
      <PageHeader
        title="Consent documents"
        description="Published versions are immutable. Publishing a new version retires the previous one; material changes ask patients to consent again."
        actions={
          orgId && (
            <CreateDocumentDialog
              organizationId={orgId}
              existing={docs.data?.map((d) => d.type) ?? []}
              onCreated={reload}
            />
          )
        }
      />
      {docs.loading && !docs.data ? (
        <LoadingState rows={3} />
      ) : docs.error ? (
        <ErrorState error={docs.error} onRetry={reload} />
      ) : docs.data!.length === 0 ? (
        <EmptyState
          title="No consent documents"
          description="Create the documents patients must review during onboarding."
        />
      ) : (
        <div className="grid gap-6">
          {docs.data!.map((d) => (
            <DocumentCard key={d.id} doc={d} onChanged={reload} />
          ))}
        </div>
      )}
    </>
  );
}

function DocumentCard({ doc, onChanged }: { doc: AdminConsentDocument; onChanged: () => void }) {
  const draft = doc.versions.find((v) => v.status === 'DRAFT');
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle>{doc.title}</CardTitle>
            <CardDescription>
              {TYPES.find(([t]) => t === doc.type)?.[1]} ·{' '}
              {doc.requiredForOnboarding ? 'required for onboarding' : 'optional'}
            </CardDescription>
          </div>
          {!draft && <DraftDialog documentId={doc.id} onSaved={onChanged} />}
        </div>
      </CardHeader>
      <CardContent className="grid gap-3">
        {doc.versions.map((v) => (
          <div key={v.id} className="rounded-md border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium">
                Version {v.version} · policy {v.policyVersion}{' '}
                {v.materialChange ? '· material change' : '· minor revision'}
              </p>
              <div className="flex items-center gap-2">
                <StatusBadge
                  status={v.status === 'PUBLISHED' ? 'ACTIVE' : v.status === 'RETIRED' ? 'INACTIVE' : 'PENDING'}
                />
                {v.status === 'DRAFT' && (
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button size="sm">Publish</Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Publish version {v.version}?</AlertDialogTitle>
                        <AlertDialogDescription>
                          The current version will be retired and this text can no longer be edited.
                          {v.materialChange
                            ? ' Patients who accepted earlier versions will be asked to consent again.'
                            : ''}
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={async () => {
                            try {
                              await consentService.publish(v.id);
                              toast.success(`Version ${v.version} published`);
                              onChanged();
                            } catch (e) {
                              toast.error(errorMessage(e));
                            }
                          }}
                        >
                          Publish
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                )}
              </div>
            </div>
            <p className="mt-2 line-clamp-3 text-sm text-muted-foreground whitespace-pre-line">{v.content}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {v.publishedAt ? `Published ${formatDateTime(v.publishedAt)} · ` : ''}SHA-256 {v.contentHash.slice(0, 16)}
              …
            </p>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

interface DocForm {
  type: string;
  title: string;
  requiredForOnboarding: boolean;
  content: string;
  policyVersion: string;
}
const docSchema = Joi.object<DocForm>({
  type: Joi.string().required().messages({ 'string.empty': 'Choose a type' }),
  title: Joi.string()
    .trim()
    .min(3)
    .max(200)
    .required()
    .messages({ 'string.empty': 'Enter a title', 'string.min': 'Enter a title' }),
  requiredForOnboarding: Joi.boolean(),
  content: Joi.string()
    .trim()
    .min(20)
    .required()
    .messages({ 'string.empty': 'Enter the document text', 'string.min': 'Enter at least 20 characters' }),
  policyVersion: Joi.string()
    .pattern(/^[A-Za-z0-9._-]{1,32}$/)
    .required()
    .messages({
      'string.empty': 'Enter a policy version',
      'string.pattern.base': 'Letters, digits, dot, dash or underscore',
    }),
});

function CreateDocumentDialog({
  organizationId,
  existing,
  onCreated,
}: {
  organizationId: string;
  existing: string[];
  onCreated: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [serverError, setServerError] = useState<string>();
  const { register, control, handleSubmit, formState, reset } = useForm<DocForm>({
    resolver: joiResolver(docSchema),
    defaultValues: { type: '', title: '', requiredForOnboarding: true, content: '', policyVersion: 'POC-2026.1' },
  });
  const submit = handleSubmit(async (v) => {
    setServerError(undefined);
    try {
      await consentService.createDocument({ organizationId, ...v, title: v.title.trim(), content: v.content.trim() });
      toast.success('Draft document created');
      reset();
      setOpen(false);
      onCreated();
    } catch (e) {
      setServerError(errorMessage(e));
    }
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <FilePlus2 aria-hidden /> New document
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>New consent document</DialogTitle>
          <DialogDescription>Created as a draft version 1. Publish it when ready.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="grid gap-4">
          <FormError message={serverError} />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Type" error={formState.errors.type?.message} required>
              {(a) => (
                <Controller
                  control={control}
                  name="type"
                  render={({ field }) => (
                    <Select value={field.value || undefined} onValueChange={field.onChange}>
                      <SelectTrigger id={a.id} className="w-full">
                        <SelectValue placeholder="Choose a type" />
                      </SelectTrigger>
                      <SelectContent>
                        {TYPES.filter(([t]) => !existing.includes(t)).map(([t, label]) => (
                          <SelectItem key={t} value={t}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              )}
            </FormField>
            <FormField label="Policy version" error={formState.errors.policyVersion?.message} required>
              {(a) => <Input {...a} {...register('policyVersion')} />}
            </FormField>
          </div>
          <FormField label="Title" error={formState.errors.title?.message} required>
            {(a) => <Input {...a} {...register('title')} />}
          </FormField>
          <FormField label="Document text" error={formState.errors.content?.message} required>
            {(a) => <Textarea rows={8} {...a} {...register('content')} />}
          </FormField>
          <div className="flex items-center gap-2">
            <Controller
              control={control}
              name="requiredForOnboarding"
              render={({ field }) => (
                <Checkbox id="req-onb" checked={field.value} onCheckedChange={(c) => field.onChange(c === true)} />
              )}
            />
            <Label htmlFor="req-onb" className="font-normal">
              Required for onboarding
            </Label>
          </div>
          <Button type="submit" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? 'Saving…' : 'Create draft'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface DraftForm {
  content: string;
  policyVersion: string;
  materialChange: boolean;
}
const draftSchema = Joi.object<DraftForm>({
  content: docSchema.extract('content'),
  policyVersion: docSchema.extract('policyVersion'),
  materialChange: Joi.boolean(),
});

function DraftDialog({ documentId, onSaved }: { documentId: string; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [serverError, setServerError] = useState<string>();
  const { register, control, handleSubmit, formState, reset } = useForm<DraftForm>({
    resolver: joiResolver(draftSchema),
    defaultValues: { content: '', policyVersion: '', materialChange: true },
  });
  const submit = handleSubmit(async (v) => {
    setServerError(undefined);
    try {
      await consentService.draftVersion(documentId, { ...v, content: v.content.trim() });
      toast.success('Draft version created');
      reset();
      setOpen(false);
      onSaved();
    } catch (e) {
      setServerError(errorMessage(e));
    }
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          New version
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Draft a new version</DialogTitle>
          <DialogDescription>The published version stays in force until you publish this draft.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="grid gap-4">
          <FormError message={serverError} />
          <FormField label="Policy version" error={formState.errors.policyVersion?.message} required>
            {(a) => <Input {...a} {...register('policyVersion')} />}
          </FormField>
          <FormField label="Document text" error={formState.errors.content?.message} required>
            {(a) => <Textarea rows={8} {...a} {...register('content')} />}
          </FormField>
          <div className="flex items-center gap-2">
            <Controller
              control={control}
              name="materialChange"
              render={({ field }) => (
                <Checkbox id="material" checked={field.value} onCheckedChange={(c) => field.onChange(c === true)} />
              )}
            />
            <Label htmlFor="material" className="font-normal">
              Material change — patients must consent again
            </Label>
          </div>
          <Button type="submit" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? 'Saving…' : 'Save draft'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
