'use client';

import React, { useState } from 'react';
import { Trophy, Share2, Download, Check, Copy } from 'lucide-react';
import { formatCurrency } from '@/shared/constants';
import type { AiAuctionPublicState } from '@/shared/ai-auction';

interface AiResultShareCardProps {
  state: AiAuctionPublicState;
}

export const AiResultShareCard: React.FC<AiResultShareCardProps> = ({ state }) => {
  const [copied, setCopied] = useState(false);
  const [downloaded, setDownloaded] = useState(false);

  const humanRank = state.rankings.find((r) => r.is_human) || state.rankings[0];
  const champion = state.rankings[0];
  if (!humanRank || !champion) return null;

  const getShareUrl = () => {
    if (typeof window === 'undefined') return '';
    return `${window.location.origin}/ai-auction?share=${encodeURIComponent(state.share_token)}`;
  };

  const handleShare = async () => {
    const url = getShareUrl();
    const text = `AI Auction Challenge: ${humanRank.team_name} finished #${humanRank.rank}/${state.rankings.length} (Rating ${humanRank.total_score}/100) vs ${state.config.bot_count} AI teams! Champion: ${champion.team_name}.`;
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({ title: 'AI Auction Challenge Results', text, url });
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

    const glow = ctx.createRadialGradient(260, 120, 40, 260, 120, 520);
    glow.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
    glow.addColorStop(1, 'rgba(7, 7, 10, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 1200, 630);

    ctx.strokeStyle = 'rgba(214, 182, 93, 0.55)';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, 1152, 582);

    ctx.fillStyle = '#D6B65D';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('SPORTS AUCTION  •  AI AUCTION CHALLENGE', 60, 82);

    ctx.fillStyle = '#38BDF8';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`VS ${state.config.bot_count} AI FRANCHISES`, 1140, 82);
    ctx.textAlign = 'left';

    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(60, 106);
    ctx.lineTo(1140, 106);
    ctx.stroke();

    ctx.fillStyle = humanRank.team_color || '#D6B65D';
    ctx.fillRect(60, 140, 12, 96);

    ctx.fillStyle = '#A6A29A';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(`YOUR FINAL RANK #${humanRank.rank} OF ${state.rankings.length}`, 92, 166);

    ctx.fillStyle = '#F4F0E6';
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText(humanRank.team_name.slice(0, 26), 92, 222);

    const tiles = [
      { label: 'TEAM RATING', value: `${humanRank.total_score} / 100` },
      { label: 'SPENT', value: formatCurrency(humanRank.amount_spent) },
      { label: 'PURSE LEFT', value: formatCurrency(humanRank.purse_remaining) },
      { label: 'OVERSEAS', value: `${humanRank.rating_breakdown.composition.overseas} / 4` },
    ];
    tiles.forEach((t, idx) => {
      const x = 60 + idx * 274;
      const y = 278;
      ctx.fillStyle = '#121318';
      ctx.fillRect(x, y, 256, 122);
      ctx.strokeStyle = 'rgba(214, 182, 93, 0.28)';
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
    ctx.fillText('AUCTION CHAMPION', 88, 472);

    ctx.fillStyle = '#F4F0E6';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(
      `${champion.team_name}${champion.is_human ? ' (YOU)' : ''} — ${champion.total_score}/100`,
      88,
      516
    );

    ctx.fillStyle = '#716D65';
    ctx.font = '14px sans-serif';
    ctx.fillText('Virtual money only • Generated locally on Sports Auction', 60, 582);

    const link = document.createElement('a');
    link.download = `ai-auction-${humanRank.team_short_code}-${state.session_id.slice(0, 6)}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 2200);
  };

  return (
    <div className="rounded-2xl border border-[#F0782D]/40 bg-gradient-to-br from-[#302C30] via-[#282528] to-[#302C30] p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#4B4449]">
        <div className="flex items-center gap-2">
          <Trophy className="w-5 h-5 text-[#F5BD18]" />
          <span className="font-display text-xl font-black text-white">Share Your Result</span>
        </div>
        <span className="text-[11px] font-bold text-[#F5BD18]">Rank #{humanRank.rank}</span>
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
          <span>{downloaded ? 'Saved PNG!' : 'Download Card'}</span>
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
