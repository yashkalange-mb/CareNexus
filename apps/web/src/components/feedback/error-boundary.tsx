import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';

interface State {
  failed: boolean;
}

/**
 * Catches rendering errors so one broken view does not blank the whole application. The error itself is not shown
 * (it may contain internals); in development it is logged to the console by React.
 */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, State> {
  override state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  override componentDidUpdate(prev: { resetKey?: string }) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  override componentDidCatch(_error: Error, _info: ErrorInfo) {
    /* intentionally not reported anywhere: errors may contain patient data */
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
        <span className="flex size-11 items-center justify-center rounded-full bg-warning-soft text-warning" aria-hidden>
          <AlertTriangle className="size-5" />
        </span>
        <h2 className="type-section">This page couldn't be displayed</h2>
        <p className="text-sm text-muted-foreground">
          Something unexpected happened while showing this page. Nothing you saved has been lost.
        </p>
        <Button variant="outline" size="sm" onClick={() => window.location.reload()}>
          <RefreshCw aria-hidden /> Reload page
        </Button>
      </div>
    );
  }
}
