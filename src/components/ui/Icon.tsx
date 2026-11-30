import React from 'react';

export type IconName =
  | 'arrow'
  | 'search'
  | 'check'
  | 'chevron'
  | 'close'
  | 'minus'
  | 'plus'
  | 'reset'
  | 'scissors'
  | 'waveform'
  | 'metro'
  | 'lightning'
  | 'fault'
  | 'external'
  | 'swap';

interface IconProps {
  name: IconName;
  size?: number;
  className?: string;
}

export const Icon: React.FC<IconProps> = ({ name, size = 16, className }) => {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.5,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className,
    'aria-hidden': true,
  };

  switch (name) {
    case 'arrow':
      return (
        <svg {...common}>
          <path d="M3 8h10M9.5 4.5 13 8l-3.5 3.5" />
        </svg>
      );
    case 'swap':
      return (
        <svg {...common}>
          <path d="M3.5 5.5h9L10 3M12.5 10.5h-9L6 13" />
        </svg>
      );
    case 'search':
      return (
        <svg {...common}>
          <circle cx="7" cy="7" r="4.5" />
          <path d="m10.5 10.5 3 3" />
        </svg>
      );
    case 'check':
      return (
        <svg {...common}>
          <path d="m3.5 8.5 3 3 6-7" />
        </svg>
      );
    case 'chevron':
      return (
        <svg {...common}>
          <path d="m4 6 4 4 4-4" />
        </svg>
      );
    case 'close':
      return (
        <svg {...common}>
          <path d="m4 4 8 8M12 4l-8 8" />
        </svg>
      );
    case 'minus':
      return (
        <svg {...common}>
          <path d="M3.5 8h9" />
        </svg>
      );
    case 'plus':
      return (
        <svg {...common}>
          <path d="M8 3.5v9M3.5 8h9" />
        </svg>
      );
    case 'reset':
      return (
        <svg {...common}>
          <path d="M3.5 6.5A4.8 4.8 0 1 1 4 10.8" />
          <path d="M3.5 3.2v3.3h3.3" />
        </svg>
      );
    case 'scissors':
      return (
        <svg {...common}>
          <circle cx="4.5" cy="4.5" r="1.8" />
          <circle cx="4.5" cy="11.5" r="1.8" />
          <path d="m6 5.8 7 5.2M6 10.2l7-5.2" />
        </svg>
      );
    case 'waveform':
      return (
        <svg {...common}>
          <path d="M2 8.5c1-2.5 2-2.5 3 0s2 2.5 3 0 2-2.5 3 0 2 2.5 3 0" />
        </svg>
      );
    case 'metro':
      return (
        <svg {...common}>
          <circle cx="8" cy="8" r="2.2" />
        </svg>
      );
    case 'lightning':
      return (
        <svg {...common}>
          <path d="M9 1.8 4 8.8h4l-1 5.4 5-7H8l1-5.4Z" />
        </svg>
      );
    case 'fault':
      return (
        <svg {...common}>
          <path d="m4.5 4.5 7 7M11.5 4.5l-7 7" />
        </svg>
      );
    case 'external':
      return (
        <svg {...common}>
          <path d="M6.5 3.5H3.5v9h9v-3M9.5 2.5h4v4M7.5 8.5l6-6" />
        </svg>
      );
  }
};
