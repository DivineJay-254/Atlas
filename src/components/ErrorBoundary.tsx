import React from 'react';

// Last line of defence for the interface. If a screen crashes, Atlas
// shows a calm recovery screen instead of a blank page. The person
// can try again in place, or reload Atlas. Nothing is sent anywhere.
interface ErrorBoundaryState {
  failed: boolean;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: Error): void {
    // Keep the console useful for debugging without printing any
    // user content. The crash log service handles consented reports.
    console.error('Atlas screen recovered from an error:', error.name);
  }

  render(): React.ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: '#05070d', color: '#e2e8f0', fontFamily: 'system-ui, sans-serif' }}>
        <section style={{ maxWidth: 460, textAlign: 'center' }} role="alert">
          <h1 style={{ fontSize: 28, marginBottom: 12 }}>Atlas hit a snag and recovered.</h1>
          <p style={{ lineHeight: 1.6, color: '#cbd5e1' }}>
            Sorry about that. Your work on this device is still here. Try again, or reload Atlas for a fresh start.
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', marginTop: 24, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => this.setState({ failed: false })}
              style={{ padding: '12px 20px', borderRadius: 999, border: '1px solid #22d3ee', background: 'transparent', color: '#a5f3fc', cursor: 'pointer', fontSize: 16 }}
            >
              Try again
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{ padding: '12px 20px', borderRadius: 999, border: 'none', background: '#0891b2', color: '#ffffff', cursor: 'pointer', fontSize: 16 }}
            >
              Reload Atlas
            </button>
          </div>
        </section>
      </main>
    );
  }
}
