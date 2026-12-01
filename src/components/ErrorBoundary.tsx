import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle } from './icons/AppIcons';
import { handleChunkError } from '../utils/chunkReload';
import { logger } from '../infrastructure/logging/logger';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export default class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    logger.error('[ErrorBoundary caught error]:', error, {
      componentStack: errorInfo.componentStack ?? undefined,
    });
    handleChunkError(error);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="min-h-[100dvh] bg-[var(--app-background)] text-[var(--text-primary)] flex items-center justify-center p-6 relative font-sans">
          {/* Decorative glows */}
          <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
            <div className="absolute top-[10%] left-[10%] w-[30%] h-[30%] bg-[var(--negative-soft)] rounded-full blur-[100px]" />
          </div>

          <div className="apple-card p-8 max-w-md w-full shadow-[var(--shadow-floating)] text-center z-10 relative">
            <div className="w-16 h-16 bg-[var(--negative-soft)] text-[var(--negative)] rounded-[var(--radius-large)] flex items-center justify-center mx-auto mb-6">
              <AlertTriangle size={28} aria-hidden="true" />
            </div>

            <h2 className="text-xl font-bold text-[var(--text-primary)] mb-2">Something went wrong</h2>
            <p className="text-xs text-[var(--text-secondary)] mb-6 leading-relaxed">
              An unexpected error occurred while loading this view. Our secure database session remains safe.
            </p>

            {this.state.error && (
              <details className="text-left bg-[var(--surface-secondary)] border border-[var(--border-subtle)] rounded-[var(--radius-medium)] p-3 mb-6 max-h-32 overflow-y-auto">
                <summary className="text-[10px] font-bold text-[var(--text-tertiary)] cursor-pointer uppercase tracking-wider select-none hover:text-[var(--text-secondary)]">
                  Technical details
                </summary>
                <p className="text-[10.5px] font-mono text-[var(--negative)] mt-2 whitespace-pre-wrap break-all leading-normal">
                  {this.state.error.toString()}
                </p>
              </details>
            )}

            <button
              onClick={this.handleReset}
              className="w-full px-5 py-2.5 text-xs font-bold bg-[var(--accent-blue)] hover:opacity-90 text-white rounded-[var(--radius-medium)] shadow-lg active:scale-[0.97] transition-all cursor-pointer ios-press"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
