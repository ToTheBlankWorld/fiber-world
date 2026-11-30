import React from 'react';

interface ChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: 'neutral' | 'reroute';
}

export const Chip: React.FC<ChipProps> = ({
  tone = 'neutral',
  className = '',
  type = 'button',
  children,
  ...rest
}) => {
  return (
    <button
      type={type}
      className={`ui-chip ${tone === 'reroute' ? 'ui-chip--reroute' : ''} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};
