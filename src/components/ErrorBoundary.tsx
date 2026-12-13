import React from 'react';
import { BUSINESS_PHONE_DISPLAY, BUSINESS_PHONE_HREF } from '../utils/constants';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-offwhite flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white rounded-2xl p-8 chrome-border text-center space-y-4">
            <h1 className="font-slab text-2xl font-extrabold text-navy">
              Something went wrong
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              We ran into a temporary issue loading this view. Please reload the page, or call/text
              us directly at{' '}
              <a href={BUSINESS_PHONE_HREF} className="font-bold text-crimson underline">
                {BUSINESS_PHONE_DISPLAY}
              </a>
              .
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center bg-navy hover:bg-navy-light text-white font-bold text-sm px-6 py-3 rounded-xl transition-colors"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
