import React from 'react';

interface AeroLogoProps {
  className?: string;
}

export const AeroLogo: React.FC<AeroLogoProps> = ({ className = 'w-8 h-8' }) => {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="aero-grad-1" x1="6" y1="4" x2="34" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="50%" stopColor="#00E5FF" />
          <stop offset="100%" stopColor="#3B82F6" />
        </linearGradient>
        <linearGradient id="aero-grad-2" x1="12" y1="16" x2="32" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22D3EE" />
          <stop offset="100%" stopColor="#8B5CF6" />
        </linearGradient>
      </defs>
      <path
        d="M20 4L6 34H13.5L20 19.5L26.5 34H34L20 4Z"
        fill="url(#aero-grad-1)"
      />
      <path
        d="M14.5 26.5L20 14.5L29 34H22.5L20 28.5L14.5 26.5Z"
        fill="url(#aero-grad-2)"
        fillOpacity="0.85"
      />
    </svg>
  );
};
