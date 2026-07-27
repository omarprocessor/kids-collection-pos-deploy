import { Component } from 'react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-background p-6 text-center">
          <p className="text-error font-bold mb-2">Something went wrong</p>
          <p className="text-on-surface-variant text-sm mb-4 max-w-md">{this.state.error.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-6 py-3 bg-primary text-white rounded-xl font-bold text-sm"
          >
            Reload
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
