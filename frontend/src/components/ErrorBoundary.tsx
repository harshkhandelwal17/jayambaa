import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#F7F8FA]">
          <div className="max-w-md w-full bg-white border border-[#E4E7EC] rounded-xl p-6 text-center space-y-4">
            <h1 className="text-lg font-bold text-[#17212B]">Something went wrong</h1>
            <p className="text-sm text-gray-600">{this.state.message || 'Please reload the page.'}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-5 rounded-lg bg-[#287A38] text-white font-semibold text-sm"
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
