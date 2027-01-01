'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { X } from 'lucide-react';
import { AuctionFormat, SportType } from '@/shared/types';
import { resolveAuctionFormat } from '@/shared/constants';

interface CreateRoomModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialSport?: SportType;
  initialFormat?: AuctionFormat;
}

export const CreateRoomModal: React.FC<CreateRoomModalProps> = ({
  isOpen,
  onClose,
  initialSport = 'IPL',
  initialFormat,
}) => {
  const router = useRouter();
  const [selectedFormat, setSelectedFormat] = useState<AuctionFormat>(() =>
    resolveAuctionFormat(initialSport, initialFormat)
  );

  useEffect(() => {
    setSelectedFormat(resolveAuctionFormat(initialSport, initialFormat));
  }, [initialSport, initialFormat, isOpen]);

  if (!isOpen) return null;

  const handleProceed = () => {
    onClose();
    if (selectedFormat === 'PKL') {
      router.push('/create?sport=pkl');
    } else if (selectedFormat === 'IPL_2027_MINI') {
      router.push('/create?format=ipl-2027-mini');
    } else {
      router.push('/create?format=ipl-mega');
    }
  };

  const formatOptions: {
    id: AuctionFormat;
    badge: string;
    title: string;
    subtitle: string;
    bullets: string[];
    accentClass: string;
    badgeClass: string;
  }[] = [
    {
      id: 'IPL_MEGA',
      badge: 'Cricket · Mega',
      title: 'IPL MEGA AUCTION',
      subtitle: 'Build Your Dream XI',
      bullets: [
        'Custom team names & colors',
        '274 verified IPL players',
        '₹100 Cr shared purse model',
      ],
      accentClass:
        selectedFormat === 'IPL_MEGA'
          ? 'border-[#F0782D] bg-[#362D30] ring-1 ring-[#F0782D]/50'
          : 'border-white/10 bg-[#302C30] hover:border-white/25',
      badgeClass: 'bg-[#F0782D]/15 text-[#F5BD18] border-[#F0782D]/35',
    },
    {
      id: 'IPL_2027_MINI',
      badge: 'Cricket · 2027 Mini',
      title: 'IPL 2027 MINI AUCTION',
      subtitle: '10 Official IPL Franchises',
      bullets: [
        '10 official franchises only',
        '1 manager per franchise',
        'No custom team names',
      ],
      accentClass:
        selectedFormat === 'IPL_2027_MINI'
          ? 'border-[#F5BD18] bg-[#362D30] ring-1 ring-[#F5BD18]/50'
          : 'border-white/10 bg-[#302C30] hover:border-white/25',
      badgeClass: 'bg-[#F5BD18]/15 text-[#F5BD18] border-[#F5BD18]/35',
    },
    {
      id: 'PKL',
      badge: 'Kabaddi · Pro',
      title: 'PKL AUCTION',
      subtitle: 'Build Your Dream Seven',
      bullets: [
        '12 official PKL franchises',
        '235 verified Kabaddi players',
        '₹5 Cr purse · Starting 7',
      ],
      accentClass:
        selectedFormat === 'PKL'
          ? 'border-[#F0782D] bg-[#362D30] ring-1 ring-[#F0782D]/50'
          : 'border-white/10 bg-[#302C30] hover:border-white/25',
      badgeClass: 'bg-[#F0782D]/15 text-[#F5BD18] border-[#F0782D]/35',
    },
  ];

  const ctaLabel =
    selectedFormat === 'IPL_2027_MINI'
      ? 'Continue to IPL 2027 Mini Setup'
      : selectedFormat === 'PKL'
        ? 'Continue to PKL Room Setup'
        : 'Continue to IPL Mega Setup';

  const ctaClass = 'bg-[#F0782D] hover:bg-[#FF8A24] text-white';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="start-auction-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto"
    >
      <div className="relative w-full max-w-3xl rounded-2xl border border-white/15 bg-[#302C30] p-5 sm:p-7 shadow-2xl my-auto">
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-[.2em] text-flare">
              Start Auction
            </span>
            <h2 id="start-auction-modal-title" className="font-display text-2xl sm:text-3xl font-bold text-floodlight mt-0.5">
              SELECT AUCTION FORMAT
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close format selector"
            className="w-8 h-8 rounded-lg border border-white/10 hover:border-white/25 bg-white/5 flex items-center justify-center text-floodlight-muted hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-floodlight-muted mt-3 leading-relaxed">
          Choose which auction format your room will host. Each format enforces its own team rules, franchise options, and scoring model.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 my-5">
          {formatOptions.map(opt => {
            const isSelected = selectedFormat === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSelectedFormat(opt.id)}
                className={`relative p-4 rounded-xl border text-left transition-all flex flex-col justify-between ${opt.accentClass}`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full border ${opt.badgeClass}`}>
                      {opt.badge}
                    </span>
                    {isSelected && (
                      <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                        Selected
                      </span>
                    )}
                  </div>
                  <h3 className="font-display text-xl font-bold text-floodlight leading-tight">
                    {opt.title}
                  </h3>
                  <div className="text-[11px] font-semibold text-floodlight-muted mt-0.5">
                    {opt.subtitle}
                  </div>
                </div>

                <ul className="text-[11px] text-floodlight-muted mt-3 pt-3 border-t border-white/10 space-y-1">
                  {opt.bullets.map(b => (
                    <li key={b} className="flex items-start gap-1.5">
                      <span className="text-flare mt-0.5">·</span>
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleProceed}
          className={`w-full py-3.5 rounded-pill font-extrabold text-sm flex items-center justify-center transition-colors active:scale-[0.99] ${ctaClass}`}
        >
          {ctaLabel}
        </button>

        <div className="mt-4 text-center text-[11px] text-floodlight-subtle">
          Virtual money only · Private multiplayer rooms
        </div>
      </div>
    </div>
  );
};
