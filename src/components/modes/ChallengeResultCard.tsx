'use client';

import React, { useState } from 'react';
import { Trophy, Share2, Download, Check, Copy } from 'lucide-react';
import { formatCurrency } from '@/shared/constants';
import type { Challenge140LeaderboardEntry, Challenge140SharePayload } from '@/shared/challenge-14-0';

interface ChallengeResultCardProps {
  sharePayload: Challenge140SharePayload;
  myEntry: Challenge140LeaderboardEntry | null;
  shareUrl?: string;
}

export const ChallengeResultCard: React.FC<ChallengeResultCardProps> = ({
  sharePayload,
  myEntry,
  shareUrl,
}) => {
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [downloaded, setDownloaded] = useState(false);

  const featured = myEntry || sharePayload.standings[0];
  const winner = sharePayload.winner;

  const resolveShareUrl = () => {
    if (shareUrl) return shareUrl;
    if (typeof window !== 'undefined') return window.location.href;
    return '';
  };

  const handleShare = async () => {
    const url = resolveShareUrl();
    const shareText = `14-0 Auction Challenge (${sharePayload.room_code}): ${featured.team_name} finished #${featured.rank} (${featured.wins}W-${featured.losses}L, Rating ${featured.team_score}/100). Champion: ${winner.team_name}!`;
    setSharing(true);
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({
          title: '14-0 Auction Challenge Results',
          text: shareText,
          url,
        });
      } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(`${shareText}\n${url}`);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      }
    } catch {
      // User cancelled share dialog or clipboard denied
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard && url) {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 2500);
        }
      } catch {
        // Silent fallback
      }
    } finally {
      setSharing(false);
    }
  };

  const handleDownloadCard = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background base
    ctx.fillStyle = '#07070A';
    ctx.fillRect(0, 0, 1200, 630);

    // Subtle stadium glow
    const glow = ctx.createRadialGradient(280, 120, 40, 280, 120, 520);
    glow.addColorStop(0, 'rgba(214, 182, 93, 0.24)');
    glow.addColorStop(1, 'rgba(7, 7, 10, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 1200, 630);

    // Outer metallic border
    ctx.strokeStyle = 'rgba(214, 182, 93, 0.55)';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, 1152, 582);

    // Top branding band
    ctx.fillStyle = '#D6B65D';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('SPORTS AUCTION  •  14-0 AUCTION CHALLENGE', 60, 82);

    ctx.fillStyle = '#8E8A81';
    ctx.font = '600 18px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`ROOM ${sharePayload.room_code}`, 1140, 82);
    ctx.textAlign = 'left';

    // Divider line
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(60, 106);
    ctx.lineTo(1140, 106);
    ctx.stroke();

    // Featured Team Header
    ctx.fillStyle = featured.team_color || '#D6B65D';
    ctx.fillRect(60, 140, 12, 96);

    ctx.fillStyle = '#A6A29A';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(`FINAL RANK #${featured.rank} OF ${sharePayload.standings.length}`, 92, 166);

    ctx.fillStyle = '#F4F0E6';
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText(featured.team_name.slice(0, 26), 92, 222);

    // 4 Stat Boxes
    const stats = [
      { label: 'RECORD (W-L)', value: `${featured.wins} - ${featured.losses}` },
      { label: 'TEAM RATING', value: `${featured.team_score} / 100` },
      { label: 'PURSE LEFT', value: formatCurrency(featured.purse_remaining) },
      { label: 'RANK', value: `#${featured.rank}` },
    ];

    stats.forEach((st, idx) => {
      const x = 60 + idx * 274;
      const y = 278;
      ctx.fillStyle = '#121318';
      ctx.fillRect(x, y, 256, 122);
      ctx.strokeStyle = 'rgba(214, 182, 93, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, 256, 122);

      ctx.fillStyle = '#8E8A81';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText(st.label, x + 22, y + 40);

      ctx.fillStyle = idx === 1 ? '#F3D88B' : '#F4F0E6';
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText(st.value, x + 22, y + 90);
    });

    // Tournament Champion Footer Banner
    ctx.fillStyle = '#16130B';
    ctx.fillRect(60, 434, 1080, 106);
    ctx.strokeStyle = 'rgba(214, 182, 93, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(60, 434, 1080, 106);

    ctx.fillStyle = '#D6B65D';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('TOURNAMENT CHAMPION', 88, 472);

    ctx.fillStyle = '#F4F0E6';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(`${winner.team_name}  (${winner.wins}W-${winner.losses}L)`, 88, 516);

    ctx.fillStyle = '#A6A29A';
    ctx.font = '15px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`SEED: ${sharePayload.simulation_seed.slice(0, 12)}`, 1112, 496);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#716D65';
    ctx.font = '14px sans-serif';
    ctx.fillText('Virtual money only • Generated locally on Sports Auction', 60, 582);

    const link = document.createElement('a');
    link.download = `14-0-challenge-${sharePayload.room_code}-${featured.team_short_code}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 2500);
  };

  if (!featured) return null;

  return (
    <div className="rounded-2xl border border-[#F0782D]/40 bg-gradient-to-br from-[#302C30] via-[#282528] to-[#302C30] p-5 sm:p-6 shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#4B4449]">
        <div className="flex items-center gap-2">
          <Trophy className="w-5 h-5 text-[#F5BD18]" />
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#F5BD18]">
              14-0 Auction Challenge
            </p>
            <h3 className="font-display text-xl sm:text-2xl font-black text-white leading-tight">
              Shareable Result Card
            </h3>
          </div>
        </div>
        <span className="font-mono text-xs px-2.5 py-1 rounded-full border border-[#4B4449] bg-[#211F21] text-[#C8C1C1]">
          Room {sharePayload.room_code}
        </span>
      </div>

      {/* Preview Card */}
      <div className="mt-4 rounded-xl border border-[#1689E8]/25 bg-[#211F21] p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-3 h-12 rounded-full shrink-0"
              style={{ backgroundColor: featured.team_color || '#D6B65D' }}
            />
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-[0.18em] text-[#C8C1C1] font-bold">
                Final Rank #{featured.rank} of {sharePayload.standings.length}
              </div>
              <div className="font-display text-2xl sm:text-3xl font-black text-white truncate">
                {featured.team_name}
              </div>
            </div>
          </div>
          <span className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-[#4ADE80]">
            Champion: {winner.team_short_code}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4">
          <div className="rounded-lg bg-[#211F21] border border-[#4B4449] p-3">
            <div className="text-[10px] uppercase tracking-wider text-[#C8C1C1]">Record</div>
            <div className="font-display text-xl font-black text-white mt-0.5">
              {featured.wins}W - {featured.losses}L
            </div>
          </div>
          <div className="rounded-lg bg-[#211F21] border border-[#4B4449] p-3">
            <div className="text-[10px] uppercase tracking-wider text-[#C8C1C1]">Team Rating</div>
            <div className="font-display text-xl font-black text-[#F5BD18] mt-0.5">
              {featured.team_score}/100
            </div>
          </div>
          <div className="rounded-lg bg-[#211F21] border border-[#4B4449] p-3">
            <div className="text-[10px] uppercase tracking-wider text-[#C8C1C1]">Purse Left</div>
            <div className="font-display text-xl font-black text-[#4ADE80] mt-0.5">
              {formatCurrency(featured.purse_remaining)}
            </div>
          </div>
          <div className="rounded-lg bg-[#211F21] border border-[#4B4449] p-3">
            <div className="text-[10px] uppercase tracking-wider text-[#C8C1C1]">Champion</div>
            <div className="font-display text-lg font-black text-white mt-0.5 truncate">
              {winner.team_name}
            </div>
          </div>
        </div>
      </div>

      {/* Share / Download Actions */}
      <div className="flex flex-col sm:flex-row gap-3 mt-4">
        <button
          type="button"
          onClick={handleShare}
          disabled={sharing}
          className="flex-1 min-h-[46px] px-5 rounded-full bg-gradient-to-r from-[#F0782D] to-[#FF8A24] text-white font-extrabold text-sm flex items-center justify-center gap-2 hover:brightness-105 transition-all cursor-pointer disabled:opacity-60"
        >
          {copied ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
          <span>{copied ? 'Result Link Copied!' : 'Share Result'}</span>
        </button>

        <button
          type="button"
          onClick={handleDownloadCard}
          className="flex-1 min-h-[46px] px-5 rounded-full border border-[#F0782D]/45 bg-[#302C30] hover:bg-[#302C30] text-white font-bold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
        >
          {downloaded ? <Check className="w-4 h-4 text-[#4ADE80]" /> : <Download className="w-4 h-4 text-[#F5BD18]" />}
          <span>{downloaded ? 'PNG Downloaded!' : 'Download Result Card'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            const url = resolveShareUrl();
            if (url && typeof navigator !== 'undefined' && navigator.clipboard) {
              navigator.clipboard.writeText(url).catch(() => {});
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }
          }}
          className="sm:w-auto min-h-[46px] px-5 rounded-full border border-[#4B4449] bg-[#211F21] hover:bg-[#302C30]/[0.08] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
        >
          <Copy className="w-4 h-4 text-[#C8C1C1]" />
          <span>Copy Link</span>
        </button>
      </div>
    </div>
  );
};
