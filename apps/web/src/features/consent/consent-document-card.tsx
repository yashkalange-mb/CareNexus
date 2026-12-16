import { FileText } from 'lucide-react';
import { useState } from 'react';
import { StatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDate } from '@/lib/format';
import type { ConsentDocument, ConsentStatus } from '@/types/onboarding';

interface Props {
  document: ConsentDocument;
  status?: ConsentStatus;
  onDecide?: (decision: 'ACCEPTED' | 'DECLINED') => Promise<void>;
  actions?: React.ReactNode;
}

/** Presents a specific document version in full before a decision is recorded against that version. */
export function ConsentDocumentCard({ document, status, onDecide, actions }: Props) {
  const [busy, setBusy] = useState<'ACCEPTED' | 'DECLINED' | null>(null);
  const decided = status && (status.status === 'ACCEPTED' || status.status === 'DECLINED');
  const decide = async (d: 'ACCEPTED' | 'DECLINED') => {
    setBusy(d);
    try {
      await onDecide?.(d);
    } finally {
      setBusy(null);
    }
  };
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="size-4 text-primary" aria-hidden />
              {document.title}
            </CardTitle>
            <CardDescription>
              Version {document.version} · published {formatDate(document.publishedAt)} · policy{' '}
              {document.policyVersion}
              {document.requiredForOnboarding ? ' · required' : ' · optional'}
            </CardDescription>
          </div>
          {status && <StatusBadge status={status.status} />}
        </div>
      </CardHeader>
      <CardContent>
        <div
          className="max-h-56 overflow-y-auto rounded-md border bg-muted/40 p-4 text-sm leading-relaxed whitespace-pre-line"
          tabIndex={0}
          aria-label={`${document.title} text`}
        >
          {document.content}
        </div>
        <p className="mt-2 font-mono text-[11px] break-all text-muted-foreground">SHA-256 {document.contentHash}</p>
      </CardContent>
      {(onDecide || actions) && (
        <CardFooter className="flex flex-wrap gap-2">
          {onDecide && (
            <>
              <Button onClick={() => decide('ACCEPTED')} disabled={busy !== null || status?.status === 'ACCEPTED'}>
                {busy === 'ACCEPTED' ? 'Saving…' : status?.status === 'ACCEPTED' ? 'Accepted' : 'I agree'}
              </Button>
              <Button
                variant="outline"
                onClick={() => decide('DECLINED')}
                disabled={busy !== null || status?.status === 'DECLINED'}
              >
                {busy === 'DECLINED' ? 'Saving…' : 'Decline'}
              </Button>
              {decided && status?.decidedAt && (
                <span className="self-center text-xs text-muted-foreground">
                  Decided {formatDate(status.decidedAt)}
                </span>
              )}
            </>
          )}
          {actions}
        </CardFooter>
      )}
    </Card>
  );
}
