'use client';

import React, { useState } from 'react';
import { Trophy, Share2, Download, Check, Copy } from 'lucide-react';
import { formatCurrency } from '@/shared/constants';
import type { RandomDraftPublicState } from '@/shared/random-draft';

export const DraftResultShareCard: React.FC<{ state: RandomDraftPublicState }> = ({ state }) => {
  const [copied, setCopied] = useState(false);
  const [downloaded, setDownloaded] = useState(false);

  const a = state.assessment;
  if (!a) return null;

  const getShareUrl = () => {
    if (typeof window === 'undefined') return '';
    return `${window.location.origin}/random-draft?share=${encodeURIComponent(state.share_token)}`;
  };

  const handleShare = async () => {
    const url = getShareUrl();
    const text = `Random Pick Draft: ${state.config.team_name} scored ${a.rating_breakdown.total_score}/100 (Grade ${a.grade}) spending ${formatCurrency(a.total_spent)} with ${a.skips_used}/3 skips used!`;
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({ title: 'Random Pick Draft Results', text, url });
      } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(`${text}\n${url}`);
        setCopied(true);
        setTimeout(() => setCopied(false), 2200);
      }
    } catch {
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard && url) {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 2200);
        }
      } catch {}
    }
  };

  const handleDownload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#07070A';
    ctx.fillRect(0, 0, 1200, 630);

    const glow = ctx.createRadialGradient(900, 140, 40, 900, 140, 520);
    glow.addColorStop(0, 'rgba(249, 115, 22, 0.24)');
    glow.addColorStop(1, 'rgba(7, 7, 10, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 1200, 630);

    ctx.strokeStyle = 'rgba(214, 182, 93, 0.55)';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, 1152, 582);

    ctx.fillStyle = '#D6B65D';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('SPORTS AUCTION  •  RANDOM PICK DRAFT', 60, 82);

    ctx.fillStyle = '#FB923C';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`GRADE ${a.grade}`, 1140, 82);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#F4F0E6';
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText(state.config.team_name.slice(0, 26), 60, 178);

    ctx.fillStyle = '#F3D88B';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(a.headline, 60, 222);

    const tiles = [
      { label: '5-PILLAR SCORE', value: `${a.rating_breakdown.total_score} / 100` },
      { label: 'TOTAL SPENT', value: formatCurrency(a.total_spent) },
      { label: 'PURSE LEFT', value: formatCurrency(a.purse_remaining) },
      { label: 'SKIPS USED', value: `${a.skips_used} / 3` },
    ];
    tiles.forEach((t, idx) => {
      const x = 60 + idx * 274;
      const y = 278;
      ctx.fillStyle = '#121318';
      ctx.fillRect(x, y, 256, 122);
      ctx.strokeStyle = 'rgba(214, 182, 93, 0.3)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, 256, 122);

      ctx.fillStyle = '#8E8A81';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText(t.label, x + 22, y + 40);

      ctx.fillStyle = idx === 0 ? '#F3D88B' : '#F4F0E6';
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText(t.value, x + 22, y + 90);
    });

    ctx.fillStyle = '#16130B';
    ctx.fillRect(60, 434, 1080, 106);
    ctx.strokeStyle = 'rgba(214, 182, 93, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(60, 434, 1080, 106);

    ctx.fillStyle = '#D6B65D';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('ROLE DISTRIBUTION', 88, 472);

    ctx.fillStyle = '#F4F0E6';
    ctx.font = 'bold 28px sans-serif';
    const r = a.role_distribution;
    ctx.fillText(`BAT ${r.BAT}  ·  BOWL ${r.BOWL}  ·  AR ${r.AR}  ·  WK ${r.WK}   |   IND ${r.indian}  ·  OS ${r.overseas}/4`, 88, 514);

    ctx.fillStyle = '#716D65';
    ctx.font = '14px sans-serif';
    ctx.fillText('Virtual money only • Generated locally on Sports Auction', 60, 582);

    const link = document.createElement('a');
    link.download = `random-pick-draft-${state.session_id.slice(0, 6)}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 2200);
  };

  return (
    <div className="rounded-2xl border border-[#F0782D]/40 bg-[#302C30] p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#4B4449]">
        <div className="flex items-center gap-2">
          <Trophy className="w-5 h-5 text-[#F5BD18]" />
          <span className="font-display text-xl font-black text-white">Share Draft Result</span>
        </div>
        <span className="text-xs font-extrabold text-[#F5BD18]">Grade {a.grade}</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-4">
        <button
          type="button"
          onClick={handleShare}
          className="min-h-[46px] px-4 rounded-full bg-gradient-to-r from-[#F0782D] to-[#FF8A24] text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
        >
          {copied ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
          <span>{copied ? 'Link Copied!' : 'Share Result'}</span>
        </button>

        <button
          type="button"
          onClick={handleDownload}
          className="min-h-[46px] px-4 rounded-full border border-[#F0782D]/40 bg-[#302C30] text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
        >
          {downloaded ? <Check className="w-4 h-4 text-[#4ADE80]" /> : <Download className="w-4 h-4 text-[#F5BD18]" />}
          <span>{downloaded ? 'PNG Saved!' : 'Download Card'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            const url = getShareUrl();
            if (url && typeof navigator !== 'undefined' && navigator.clipboard) {
              navigator.clipboard.writeText(url).catch(() => {});
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }
          }}
          className="min-h-[46px] px-4 rounded-full border border-[#4B4449] bg-[#211F21] text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
        >
          <Copy className="w-4 h-4 text-[#C8C1C1]" />
          <span>Copy Link</span>
        </button>
      </div>
    </div>
  );
};
