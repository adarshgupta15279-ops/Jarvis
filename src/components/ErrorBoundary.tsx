import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let message = error.message || 'Something went wrong.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && parsed.error && parsed.operationType) {
        message = `Database ${parsed.operationType} failed on ${parsed.path || 'resource'}: ${parsed.error}`;
      }
    } catch {
      // Plain error message
    }
    return { hasError: true, message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#050b1f] text-[#eaf2ff]">
          <div className="max-w-md w-full rounded-2xl border border-[#1d3a7a] bg-[#0b1736] p-6 text-center shadow-2xl">
            <h1 className="text-xl font-bold text-[#fbbf24] mb-2">Something went wrong</h1>
            <p className="text-sm text-[#93a9d6] mb-5 break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-full bg-gradient-to-r from-[#fbbf24] to-[#f59e0b] px-6 py-2.5 text-sm font-bold text-[#1a1200] cursor-pointer hover:-translate-y-0.5 transition"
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
