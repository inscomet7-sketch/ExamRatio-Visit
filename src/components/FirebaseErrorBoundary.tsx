import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class FirebaseErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    let display = error.message || 'An unexpected application error occurred.';
    try {
      const parsed = JSON.parse(display) as { error?: string; operationType?: string };
      if (parsed && typeof parsed.error === 'string') {
        display = parsed.error;
      }
    } catch {
      // plain error message
    }
    return { hasError: true, message: display };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application boundary caught error:', error.message, info.componentStack);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[var(--er-bg)] text-[var(--er-text)] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] p-6 text-center space-y-4 shadow-xl">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-rose-500/12 border border-rose-500/35 text-rose-500 flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="font-display text-lg font-bold text-[var(--er-text)]">
              Something went wrong
            </h2>
            <p className="text-xs text-[var(--er-text-secondary)] leading-relaxed">
              {this.state.message}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false, message: '' });
              window.location.reload();
            }}
            className="er-btn-primary min-h-[44px] px-5 rounded-xl text-xs inline-flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reload ExamRatio</span>
          </button>
        </div>
      </div>
    );
  }
}
