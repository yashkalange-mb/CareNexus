import { AlertCircle } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';

/** Form-level error summary. Field-level errors are rendered by FormField. */
export function FormError({ message, title }: { message?: string; title?: string }) {
  if (!message) return null;
  return (
    <Alert variant="destructive" role="alert">
      <AlertCircle aria-hidden />
      {title && <div className="col-start-2 font-semibold text-destructive">{title}</div>}
      <AlertDescription className="text-foreground/90">{message}</AlertDescription>
    </Alert>
  );
}
