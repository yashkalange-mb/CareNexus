import { joiResolver } from '@hookform/resolvers/joi';
import Joi from 'joi';
import { AlertTriangle, Eye, FilePlus2, FileText, FileStack, Pencil, Send } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { useAuth } from '@/app/providers/auth-context';
import { PageHeader } from '@/components/common/page-header';
import { StatusBadge, Tag } from '@/components/common/status-badge';
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/page-states';
import { FormError } from '@/components/feedback/form-error';
import { ConfirmDialog } from '@/components/forms/confirm-dialog';
import { FormField } from '@/components/forms/form-field';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useAsyncResource } from '@/hooks/use-async-resource';
import { notifyError } from '@/lib/errors';
import { formatDate, formatDateTime } from '@/lib/format';
import { CONSENT_TYPE_LABEL } from '@/lib/labels';
import { cn } from '@/lib/utils';
import { errorMessage } from '@/services/api-error';
import { consentService, type AdminConsentDocument, type AdminConsentVersion } from '@/services/consent.service';

const TYPES = Object.entries(CONSENT_TYPE_LABEL) as Array<[string, string]>;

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
            <CreateDocumentDialog organizationId={orgId} existing={docs.data?.map((d) => d.type) ?? []} onCreated={reload} />
          )
        }
      />
      {docs.loading && !docs.data ? (
        <LoadingState rows={3} label="Loading consent documents" />
      ) : docs.error ? (
        <ErrorState error={docs.error} onRetry={reload} />
      ) : docs.data!.length === 0 ? (
        <EmptyState
          icon={FileText}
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
  const versions = [...doc.versions].sort((a, b) => b.version - a.version);
  const draft = versions.find((v) => v.status === 'DRAFT');
  const published = versions.find((v) => v.status === 'PUBLISHED');
  return (
    <article className="overflow-hidden rounded-xl border bg-card shadow-xs" aria-labelledby={`doc-${doc.id}`}>
      <header className="flex flex-wrap items-start justify-between gap-3 p-5">
        <div className="flex min-w-0 gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-soft-foreground" aria-hidden>
            <FileText className="size-5" />
          </span>
          <div className="min-w-0">
            <h2 id={`doc-${doc.id}`} className="type-card-title">
              {doc.title}
            </h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              {CONSENT_TYPE_LABEL[doc.type] ?? doc.type}
              <Tag tone={doc.requiredForOnboarding ? 'primary' : 'neutral'}>{doc.requiredForOnboarding ? 'Required' : 'Optional'}</Tag>
              {published ? (
                <span>
                  · Version {published.version} in force since {formatDate(published.publishedAt)}
                </span>
              ) : (
                <span>· Not published yet</span>
              )}
            </p>
          </div>
        </div>
        {!draft && <VersionDialog mode="create" documentId={doc.id} basePolicy={published?.policyVersion} onSaved={onChanged} />}
      </header>
      <div className="border-t">
        <h3 className="sr-only">Version history</h3>
        <ol className="divide-y">
          {versions.map((v) => (
            <VersionRow key={v.id} doc={doc} v={v} onChanged={onChanged} />
          ))}
        </ol>
      </div>
    </article>
  );
}

function VersionRow({ doc, v, onChanged }: { doc: AdminConsentDocument; v: AdminConsentVersion; onChanged: () => void }) {
  return (
    <li className={cn('flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between', v.status === 'DRAFT' && 'bg-surface-muted/50')}>
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
          Version {v.version}
          <StatusBadge domain="consentVersion" status={v.status} size="sm" />
          <Tag tone={v.materialChange ? 'warning' : 'neutral'}>{v.materialChange ? 'Material change' : 'Minor revision'}</Tag>
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Policy {v.policyVersion}
          {v.publishedAt ? ` · Published ${formatDateTime(v.publishedAt)}` : ' · Not published'}
          <span className="hidden md:inline"> · SHA-256 {v.contentHash.slice(0, 12)}…</span>
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <PreviewDialog doc={doc} v={v} />
        {v.status === 'DRAFT' && (
          <>
            <VersionDialog mode="edit" version={v} onSaved={onChanged} />
            <ConfirmDialog
              trigger={
                <Button size="sm">
                  <Send aria-hidden /> Publish
                </Button>
              }
              title={`Publish version ${v.version} of “${doc.title}”?`}
              description="The current version is retired and this text can no longer be edited. Every future decision is recorded against this version."
              confirmLabel="Publish"
              onConfirm={async () => {
                try {
                  await consentService.publish(v.id);
                  toast.success(`Version ${v.version} published`);
                  onChanged();
                } catch (e) {
                  notifyError(e);
                }
              }}
            >
              {v.materialChange ? (
                <Alert variant="warning">
                  <AlertTriangle aria-hidden />
                  <AlertTitle>Patients will be asked to consent again</AlertTitle>
                  <AlertDescription>
                    This is marked as a material change. Patients who accepted an earlier version will see “Review needed”
                    {doc.type === 'TREATMENT'
                      ? ', and clinicians cannot make clinical changes for them until they accept the new version.'
                      : ' until they decide on the new version.'}
                  </AlertDescription>
                </Alert>
              ) : (
                <p className="rounded-lg border bg-surface-muted/60 p-3 text-sm text-muted-foreground">
                  Minor revision: existing acceptances remain valid.
                </p>
              )}
            </ConfirmDialog>
          </>
        )}
      </div>
    </li>
  );
}

function PreviewDialog({ doc, v }: { doc: AdminConsentDocument; v: AdminConsentVersion }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost" aria-label={`Preview version ${v.version}`}>
          <Eye aria-hidden /> Preview
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {doc.title} · version {v.version}
          </DialogTitle>
          <DialogDescription>As patients see it. Policy {v.policyVersion}.</DialogDescription>
        </DialogHeader>
        <div
          className="max-h-[55vh] overflow-y-auto rounded-lg border bg-surface-muted/60 p-4 text-sm leading-relaxed whitespace-pre-line"
          tabIndex={0}
          role="document"
          aria-label={`${doc.title} version ${v.version} text`}
        >
          {v.content}
        </div>
        <p className="font-mono text-xs break-all text-muted-foreground">SHA-256 {v.contentHash}</p>
      </DialogContent>
    </Dialog>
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
      <DialogContent className="sm:max-w-2xl" onInteractOutside={(e) => formState.isDirty && e.preventDefault()}>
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
          <div className="flex items-center gap-2.5">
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
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={formState.isSubmitting}>
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" loading={formState.isSubmitting}>
              Create draft
            </Button>
          </DialogFooter>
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

type VersionDialogProps =
  | { mode: 'create'; documentId: string; basePolicy?: string; onSaved: () => void }
  | { mode: 'edit'; version: AdminConsentVersion; onSaved: () => void };

/** Drafts a new version, or edits an unpublished draft. Published versions are never editable. */
function VersionDialog(props: VersionDialogProps) {
  const editing = props.mode === 'edit';
  const [open, setOpen] = useState(false);
  const [serverError, setServerError] = useState<string>();
  const defaults: DraftForm = editing
    ? { content: props.version.content, policyVersion: props.version.policyVersion, materialChange: props.version.materialChange }
    : { content: '', policyVersion: props.basePolicy ?? '', materialChange: true };
  const { register, control, handleSubmit, formState, reset } = useForm<DraftForm>({
    resolver: joiResolver(draftSchema),
    defaultValues: defaults,
  });
  const material = useWatch({ control, name: 'materialChange' });
  const submit = handleSubmit(async (v) => {
    setServerError(undefined);
    try {
      if (props.mode === 'edit') await consentService.editDraft(props.version.id, { ...v, content: v.content.trim() });
      else await consentService.draftVersion(props.documentId, { ...v, content: v.content.trim() });
      toast.success(editing ? 'Draft updated' : 'Draft version created');
      setOpen(false);
      props.onSaved();
    } catch (e) {
      setServerError(errorMessage(e));
    }
  });
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) reset(defaults);
        else setServerError(undefined);
      }}
    >
      <DialogTrigger asChild>
        {editing ? (
          <Button size="sm" variant="outline">
            <Pencil aria-hidden /> Edit draft
          </Button>
        ) : (
          <Button size="sm" variant="outline">
            <FileStack aria-hidden /> New version
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl" onInteractOutside={(e) => formState.isDirty && e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{editing ? `Edit draft version ${props.version.version}` : 'Draft a new version'}</DialogTitle>
          <DialogDescription>The published version stays in force until you publish this draft.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="grid gap-4">
          <FormError message={serverError} />
          <FormField label="Policy version" error={formState.errors.policyVersion?.message} description="For example POC-2026.2" required>
            {(a) => <Input {...a} {...register('policyVersion')} />}
          </FormField>
          <FormField label="Document text" error={formState.errors.content?.message} required>
            {(a) => <Textarea rows={10} {...a} {...register('content')} />}
          </FormField>
          <div className="grid gap-2">
            <div className="flex items-start gap-2.5">
              <Controller
                control={control}
                name="materialChange"
                render={({ field }) => (
                  <Checkbox id={`material-${editing ? props.version.id : props.documentId}`} className="mt-0.5" checked={field.value} onCheckedChange={(c) => field.onChange(c === true)} />
                )}
              />
              <Label htmlFor={`material-${editing ? props.version.id : props.documentId}`} className="leading-snug font-normal">
                Material change — patients must consent again
              </Label>
            </div>
            {material && (
              <p className="rounded-lg border border-warning-border bg-warning-soft/60 p-3 text-sm text-foreground">
                When published, every patient who accepted an earlier version will be asked to review and decide again.
              </p>
            )}
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={formState.isSubmitting}>
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" loading={formState.isSubmitting}>
              {editing ? 'Save draft' : 'Create draft'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
