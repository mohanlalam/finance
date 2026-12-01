import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from './icons/AppIcons';
import { handleChunkError } from '../utils/chunkReload';
import { logger } from '../infrastructure/logging/logger';

interface SectionErrorBoundaryProps {
  children: ReactNode;
  sectionName?: string;
}

interface SectionErrorBoundaryState {
  hasError: boolean;
  message: string;
}

/**
 * Lightweight error boundary for individual dashboard sections.
 * Instead of crashing the whole app, shows an inline error card with retry.
 */
export default class SectionErrorBoundary extends Component<SectionErrorBoundaryProps, SectionErrorBoundaryState> {
  state: SectionErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): SectionErrorBoundaryState {
    return {
      hasError: true,
      message: error.message,
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    logger.error(`[${this.props.sectionName ?? 'section'}] render error`, error, { componentStack: info.componentStack });
    handleChunkError(error);
  }

  handleRetry = () => {
    const isChunkError = 
      this.state.message.includes('dynamically imported module') ||
      this.state.message.includes('chunk load') ||
      this.state.message.includes('Loading chunk') ||
      this.state.message.includes('loading chunk') ||
      this.state.message.includes('Importing a module script failed') ||
      this.state.message.includes('module script failed');

    const isStaleCache = this.state.message.includes('is not defined');
      
    if (isChunkError || isStaleCache) {
      window.location.reload();
    } else {
      this.setState({ hasError: false, message: '' });
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="bg-[var(--negative-soft)] border border-[var(--negative)]/30 rounded-[var(--radius-large)] p-6 text-center"
          role="alert"
        >
          <AlertTriangle size={24} className="mx-auto text-[var(--negative)] mb-3" />
          <p className="text-sm font-semibold text-[var(--negative)] mb-1">
            {this.props.sectionName ?? 'This section'} encountered an error
          </p>
          <p className="text-xs text-[var(--text-secondary)] mb-4">{this.state.message}</p>
          <button
            onClick={this.handleRetry}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--negative)] bg-[var(--surface)] border border-[var(--negative)]/30 rounded-[var(--radius-small)] px-3 py-1.5 hover:bg-[var(--surface-secondary)] transition-colors ios-press cursor-pointer"
          >
            <RefreshCw size={12} />
            Try Again
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
