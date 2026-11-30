import React from 'react';
import { PRODUCT_NAME, WORDMARK_LINES } from '../lib/constants';

export const Wordmark: React.FC = () => {
  return (
    <h1 className="wordmark hud-item" aria-label={PRODUCT_NAME}>
      {WORDMARK_LINES.map((line) => (
        <span key={line} className="wordmark__line" aria-hidden="true">
          {line}
        </span>
      ))}
    </h1>
  );
};
