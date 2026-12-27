import React from 'react';

interface SportsAuctionLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Official prepared Auction Strikers brand crest using the exact original
 * logo asset (`/images/jerseys/auction-strikers/logo.webp`).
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
    <span
      className={`relative inline-flex items-center justify-center rounded-xl bg-gradient-to-br from-[#19160E] via-[#0F1014] to-[#08090C] border border-[#D6B65D]/45 p-1 shadow-[0_4px_16px_rgba(214,182,93,0.18)] shrink-0 overflow-hidden ${sizeClass} ${className}`}
    >
      <img
        src="/images/jerseys/auction-strikers/logo.webp"
        alt="Sports Auction Logo"
        className="w-full h-full object-contain block"
      />
    </span>
  );
};
