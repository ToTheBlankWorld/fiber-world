import React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'secondary' | 'reroute' | 'primary' | 'ghost';
  size?: 'xs' | 'sm' | 'md';
  iconOnly?: boolean;
  fullWidth?: boolean;
  tone?: 'danger' | 'blue';
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'secondary',
      size = 'sm',
      iconOnly = false,
      fullWidth = false,
      tone,
      className = '',
      type = 'button',
      children,
      ...rest
    },
    ref,
  ) => {
    const classes = [
      'ui-btn',
      `ui-btn--${variant}`,
      `ui-btn--${size}`,
      iconOnly ? 'ui-btn--icon' : '',
      fullWidth ? 'ui-btn--full' : '',
      tone === 'danger' ? 'ui-btn--danger-text' : tone === 'blue' ? 'ui-btn--blue-text' : '',
      className,
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <button ref={ref} type={type} className={classes} {...rest}>
        {children}
      </button>
    );
  },
);

Button.displayName = 'Button';
