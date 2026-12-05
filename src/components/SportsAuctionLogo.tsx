import React from 'react';

interface SportsAuctionLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Custom Sports Auction brand emblem representing both IPL Cricket (gold, left)
 * and PKL Kabaddi (purple, right) in a unified obsidian athletic crest.
 */
export const SportsAuctionLogo: React.FC<SportsAuctionLogoProps> = ({
  size = 'md',
  className = '',
}) => {
  const sizeClass =
    size === 'sm'
      ? 'w-8 h-8 sm:w-9 sm:h-9'
      : size === 'lg'
      ? 'w-12 h-12'
      : 'w-10 h-10';

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className={`${sizeClass} shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id="sa-gold" x1="4" y1="6" x2="24" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F9D976" />
          <stop offset="55%" stopColor="#D6B65D" />
          <stop offset="100%" stopColor="#9C7824" />
        </linearGradient>
        <linearGradient id="sa-purple" x1="24" y1="6" x2="44" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#C084FC" />
          <stop offset="55%" stopColor="#9333EA" />
          <stop offset="100%" stopColor="#581C87" />
        </linearGradient>
        <linearGradient id="sa-shield-bg" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#14151B" />
          <stop offset="100%" stopColor="#08090C" />
        </linearGradient>
        <linearGradient id="sa-border" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F5C443" />
          <stop offset="50%" stopColor="#B89643" />
          <stop offset="100%" stopColor="#9333EA" />
        </linearGradient>
      </defs>

      {/* Athletic Shield Frame */}
      <path
        d="M24 3L42 9.5V23.5C42 33.8 34.2 41.6 24 45C13.8 41.6 6 33.8 6 23.5V9.5L24 3Z"
        fill="url(#sa-shield-bg)"
        stroke="url(#sa-border)"
        strokeWidth="2"
        strokeLinejoin="round"
      />

      {/* Inner Split Field Accents */}
      <path
        d="M24 6.2L9 11.6V23.2C9 31.6 15.2 38.2 23.4 41.4L24 6.2Z"
        fill="url(#sa-gold)"
        fillOpacity="0.11"
      />
      <path
        d="M24 6.2L39 11.6V23.2C39 31.6 32.8 38.2 24.6 41.4L24 6.2Z"
        fill="url(#sa-purple)"
        fillOpacity="0.14"
      />

      {/* Center Arena Divider */}
      <line
        x1="24"
        y1="7"
        x2="24"
        y2="41"
        stroke="#FFFFFF"
        strokeOpacity="0.18"
        strokeWidth="1.2"
        strokeLinecap="round"
      />

      {/* LEFT: Cricket Wickets (3 Stumps + Bails) & Ball */}
      <g stroke="url(#sa-gold)" strokeLinecap="round" strokeLinejoin="round">
        {/* Three Stumps */}
        <line x1="12.5" y1="16.5" x2="12.5" y2="33" strokeWidth="1.9" />
        <line x1="16" y1="16.5" x2="16" y2="33" strokeWidth="1.9" />
        <line x1="19.5" y1="16.5" x2="19.5" y2="33" strokeWidth="1.9" />
        {/* Bails */}
        <line x1="12" y1="15.2" x2="15.4" y2="15.2" strokeWidth="1.7" />
        <line x1="16.6" y1="15.2" x2="20" y2="15.2" strokeWidth="1.7" />
      </g>
      {/* Cricket Ball */}
      <circle cx="16" cy="27.5" r="2.7" fill="url(#sa-gold)" />
      <path d="M14.3 26.2C15.5 27.1 16.5 28 17.7 28.8" stroke="#0B0C10" strokeWidth="0.9" strokeLinecap="round" />

      {/* RIGHT: Kabaddi Mat Mid-line & Dynamic Raider Crest */}
      {/* Kabaddi Mat Arc & Midline */}
      <path
        d="M27.5 32.5H36.5"
        stroke="url(#sa-purple)"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M28 29C30.2 26.5 34.5 26.5 36.5 29"
        stroke="#C084FC"
        strokeOpacity="0.7"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      {/* Stylized Kabaddi Raider Silhouette (head + lunging torso + reaching raid arm) */}
      <circle cx="33.5" cy="15.2" r="2.3" fill="url(#sa-purple)" />
      <path
        d="M27.2 21.8L32.2 19.2L35.8 23.2L33.8 29.2"
        stroke="url(#sa-purple)"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M32.2 19.6L37.4 18.8"
        stroke="#D8B4FE"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
};
