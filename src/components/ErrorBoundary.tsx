import React from 'react';
import { PRODUCT_NAME } from '../lib/constants';
import { Button } from './ui/Button';

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="error-overlay" role="alert">
          <div className="error-card ui-surface-card">
            <h1 className="error-card__title">{PRODUCT_NAME}</h1>
            <p className="error-card__message">
              Renderer encountered an unexpected error: {this.state.error.message}
            </p>
            <Button variant="primary" size="md" onClick={() => window.location.reload()}>
              Reload view
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export const WebGLFallbackCard: React.FC = () => (
  <div className="error-overlay" role="alert">
    <div className="webgl-fallback-bg" aria-hidden="true">
      <svg width="460" height="460" viewBox="0 0 460 460">
        <circle cx="230" cy="230" r="200" fill="#0E1014" stroke="#3C93FF" strokeOpacity="0.4" strokeWidth="1.5" />
        <ellipse cx="230" cy="230" rx="200" ry="70" fill="none" stroke="#52B2FF" strokeOpacity="0.2" />
        <ellipse cx="230" cy="230" rx="90" ry="200" fill="none" stroke="#52B2FF" strokeOpacity="0.2" />
        <path d="M90 190 Q230 140 370 210" fill="none" stroke="#74CEFF" strokeWidth="2" />
      </svg>
    </div>
    <div className="error-card ui-surface-card">
      <h1 className="error-card__title">This atlas needs WebGL</h1>
      <p className="error-card__message">
        Your browser or graphics driver could not create a WebGL rendering context for the 3D
        fiber-optic globe.
      </p>
      <Button variant="primary" size="md" onClick={() => window.location.reload()}>
        Reload
      </Button>
    </div>
  </div>
);

export const DataErrorCard: React.FC<{ message: string }> = ({ message }) => (
  <div className="error-overlay" role="alert">
    <div className="error-card ui-surface-card">
      <h1 className="error-card__title">Unable to load the atlas</h1>
      <p className="error-card__message">{message}</p>
      <Button variant="primary" size="md" onClick={() => window.location.reload()}>
        Reload
      </Button>
    </div>
  </div>
);
