'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { HeroSection } from '@/components/HeroSection';
import { ChallengeModesSection } from '@/components/modes/ChallengeModesSection';
import { AnnouncementTicker } from '@/components/AnnouncementTicker';
import { SportsSelectionSection } from '@/components/SportsSelectionSection';
import { HowItWorksSection } from '@/components/HowItWorksSection';
import { PlatformFeaturesSection } from '@/components/PlatformFeaturesSection';
import { PlatformStatsSection } from '@/components/PlatformStatsSection';
import { FinalCtaSection } from '@/components/FinalCtaSection';
import { FooterSection } from '@/components/FooterSection';
import { ResumeAuctionModal } from '@/components/ResumeAuctionModal';
import { CreateRoomModal } from '@/components/CreateRoomModal';
import { JoinRoomModal } from '@/components/JoinRoomModal';
import { ALL_PLAYERS } from '@/shared/player-data';
import { ALL_PKL_PLAYERS, PKL_FRANCHISES } from '@/shared/pkl-player-data';
import { OFFICIAL_IPL_FRANCHISES } from '@/shared/constants';
import { AuctionFormat } from '@/shared/types';

export default function SportsAuctionHomePage() {
  const router = useRouter();
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [joinModalOpen, setJoinModalOpen] = useState(false);
  const [targetFormat, setTargetFormat] = useState<AuctionFormat>('IPL_2027_MINI');

  const navigateToFormat = (format: AuctionFormat) => {
    setTargetFormat(format);
    if (format === 'PKL') {
      router.push('/create?sport=pkl');
    } else if (format === 'IPL_2027_MINI') {
      router.push('/create?format=ipl-2027-mini');
    } else {
      router.push('/create?format=ipl-mega');
    }
  };

  const handleOpenCreate = (target?: AuctionFormat | 'IPL' | 'PKL') => {
    if (target === 'PKL') {
      navigateToFormat('PKL');
    } else if (target === 'IPL_2027_MINI') {
      navigateToFormat('IPL_2027_MINI');
    } else if (target === 'IPL' || target === 'IPL_MEGA') {
      navigateToFormat('IPL_MEGA');
    } else {
      setTargetFormat('IPL_2027_MINI');
      setCreateModalOpen(true);
    }
  };

  const handleOpenJoin = () => {
    setJoinModalOpen(true);
  };

  const handleEnterArena = (format: AuctionFormat) => {
    navigateToFormat(format);
  };

  return (
    <div className="relative min-h-screen bg-[#FFF8F2] text-[#292526] flex flex-col selection:bg-[#FFE6D2] selection:text-[#292526]">
      {/* Resume Active Auction Session Modal if user had an in-flight auction */}
      <ResumeAuctionModal />

      {/* Start Auction Format Selector & Join Modals */}
      <CreateRoomModal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        initialFormat={targetFormat}
      />
      <JoinRoomModal
        isOpen={joinModalOpen}
        onClose={() => setJoinModalOpen(false)}
      />

      {/* 1. Continuous Scrolling Auction Strip Immediately Below Header */}
      <AnnouncementTicker />

      {/* 2. Existing Approved Hero Spotlight — IPL 2027 Mini Auction */}
      <HeroSection
        onCreateRoom={handleOpenCreate}
        onJoinRoom={handleOpenJoin}
      />

      {/* 2b. New IPL Challenge Modes (14-0 Multiplayer & AI Solo — Independent Desktop/Mobile) */}
      <ChallengeModesSection />

      {/* 3. Explore Auction Experiences (Interactive Horizontal Carousel) */}
      <SportsSelectionSection
        iplPlayerCount={ALL_PLAYERS.length}
        pklPlayerCount={ALL_PKL_PLAYERS.length}
        onEnterArena={handleEnterArena}
      />

      {/* 4. How It Works (3-Step Flow) */}
      <HowItWorksSection />

      {/* 5. Why Sports Auction? (5 Core Capabilities) */}
      <PlatformFeaturesSection />

      {/* 6. Platform Registry & Verified Arena Counts */}
      <PlatformStatsSection
        initialStats={{
          iplPlayers: ALL_PLAYERS.length,
          pklPlayers: ALL_PKL_PLAYERS.length,
          iplFranchises: OFFICIAL_IPL_FRANCHISES.length,
          pklFranchises: PKL_FRANCHISES.length,
        }}
      />

      {/* 7. Final Call to Action */}
      <FinalCtaSection
        onCreateRoom={handleOpenCreate}
        onJoinRoom={handleOpenJoin}
      />

      {/* 8. Footer */}
      <FooterSection />
    </div>
  );
}
