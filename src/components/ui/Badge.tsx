import React from 'react';

interface BadgeProps {
  variant?: 'tile' | 'kbd' | 'fault' | 'subsea';
  className?: string;
  children: React.ReactNode;
}

export const Badge: React.FC<BadgeProps> = ({ variant = 'tile', className = '', children }) => {
  return <span className={`ui-badge ui-badge--${variant} ${className}`}>{children}</span>;
};
