import { AlertTriangle } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from './Button';
import { recordAdminTechEvent } from '../../lib/adminTechLog';

type ErrorBoundaryProps = {
  children: ReactNode;
  fallbackTitle?: string;
  resetKey?: string;
};

type ErrorBoundaryState = {
  error: Error | null;
};

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary]', error, info.componentStack);
    recordAdminTechEvent('UI_BOUNDARY');
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  private handleRetry = () => {
    this.setState({ error: null });
  };

  render() {
    if (this.state.error) {
      return (
        <div
          className="flex min-h-[40vh] flex-col items-center justify-center gap-4 rounded-2xl border border-destructive/30 bg-destructive/5 p-8 text-center"
          role="alert"
        >
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-destructive/15 text-destructive">
            <AlertTriangle className="h-7 w-7" />
          </span>
          <div>
            <h2 className="text-lg font-bold">{this.props.fallbackTitle ?? 'אירעה תקלה בלתי צפויה'}</h2>
            <p className="text-meta mt-2 max-w-md text-sm">
              רעננו את העמוד או נסו שוב. אם הבעיה נמשכת, פנו לתמיכה עם תיאור קצר של הפעולה שביצעתם.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <Button type="button" onClick={this.handleRetry}>
              נסה שוב
            </Button>
            <Button type="button" variant="outline" onClick={() => window.location.reload()}>
              רענון עמוד
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}