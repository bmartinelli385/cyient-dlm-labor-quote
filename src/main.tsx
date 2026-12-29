import { Component, StrictMode, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App';

declare global {
  interface Window {
    __CYIENT_APP_MOUNTED__?: boolean;
  }
}

interface ErrorBoundaryState {
  error: Error | null;
}

class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Application render error:', error, info);
    try {
      void fetch('/api/client-error', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: error.message,
          source: 'React.ErrorBoundary',
          stack: [error.stack, info.componentStack].filter(Boolean).join('\n\n'),
          url: window.location.href,
          userAgent: navigator.userAgent,
        }),
      }).catch(() => {});
    } catch {
      // Ignore error reporting failures
    }
  }

  render() {
    if (this.state.error) {
      return (
        <div
          className="min-h-screen flex items-center justify-center bg-[#F4F5F6] p-6 text-[#373A3D]"
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#F4F5F6',
            color: '#373A3D',
            fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
            padding: '24px',
          }}
        >
          <div
            className="max-w-xl w-full bg-white border border-rose-200 rounded-xl shadow-md p-6 space-y-3"
            style={{
              maxWidth: '640px',
              width: '100%',
              backgroundColor: '#FFFFFF',
              border: '1px solid #FECACA',
              borderRadius: '12px',
              padding: '24px',
              boxShadow: '0 4px 12px rgba(0, 0, 0, 0.08)',
            }}
          >
            <h1
              className="text-lg font-bold text-rose-700"
              style={{ margin: '0 0 8px', fontSize: '18px', fontWeight: 700, color: '#BE123C' }}
            >
              Something went wrong loading the app
            </h1>
            <p
              className="text-sm text-[#53565A]"
              style={{ margin: '0 0 12px', fontSize: '13px', color: '#53565A' }}
            >
              Try reloading the window. If this persists, check the details below or{' '}
              <code>cyient-quote-data\server.log</code>:
            </p>
            <pre
              className="text-xs font-mono bg-rose-50 text-rose-900 border border-rose-200 rounded-lg p-3 overflow-x-auto whitespace-pre-wrap"
              style={{
                margin: '0 0 12px',
                padding: '10px 12px',
                backgroundColor: '#FFF1F2',
                border: '1px solid #FECDD3',
                borderRadius: '8px',
                fontSize: '12px',
                fontFamily: 'Consolas, monospace',
                color: '#881337',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                maxHeight: '280px',
                overflow: 'auto',
              }}
            >
              {this.state.error.message}
              {this.state.error.stack ? `\n\n${this.state.error.stack}` : ''}
            </pre>
            <button
              onClick={() => window.location.reload()}
              className="cyient-btn-primary text-xs"
              style={{
                backgroundColor: '#009CA6',
                color: '#FFFFFF',
                border: 'none',
                borderRadius: '7px',
                padding: '8px 16px',
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);

window.__CYIENT_APP_MOUNTED__ = true;
