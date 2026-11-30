import React from 'react';
import { ThinkingOrb } from 'thinking-orbs';
import { prefersReducedMotion } from '../lib/animation';

interface LoadingScreenProps {
  leaving: boolean;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({ leaving }) => {
  const reduced = prefersReducedMotion();

  return (
    <div
      className={`loading-screen ${leaving ? 'is-leaving' : ''}`}
      role="status"
      aria-label="Searching global optical backbone"
    >
      <ThinkingOrb
        state="searching"
        size={64}
        theme="dark"
        paused={reduced}
        aria-hidden="true"
      />
      <p className="loading-screen__label">Searching…</p>
    </div>
  );
};
