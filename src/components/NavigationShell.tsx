'use client';

import React, { useState, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Trophy,
  BarChart2,
  History as HistoryIcon,
  Home,
  Users,
  User,
} from 'lucide-react';
import { SportsAuctionLogo } from '@/components/SportsAuctionLogo';
import { SoundToggle } from '@/components/SoundToggle';
import { UserNav } from '@/components/UserNav';
import { NotificationsPopover } from '@/components/NotificationsPopover';
import { LeaderboardModal } from '@/components/LeaderboardModal';

export const NavigationShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const pathname = usePathname() || '';
  const router = useRouter();
  const isRoomPage = pathname.startsWith('/room/');
  const [isLeaderboardOpen, setIsLeaderboardOpen] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    try {
      const cached = localStorage.getItem('ipl_auth_cache');
      setIsAuthenticated(!!cached);
    } catch {
      setIsAuthenticated(false);
    }

    const handleAuthChange = (e: Event) => {
      const customEvent = e as CustomEvent<any>;
      setIsAuthenticated(!!customEvent.detail);
    };

    window.addEventListener('ipl-auth-change', handleAuthChange);
    window.addEventListener('auth-change', handleAuthChange);
    return () => {
      window.removeEventListener('ipl-auth-change', handleAuthChange);
      window.removeEventListener('auth-change', handleAuthChange);
    };
  }, []);

  const handleProfileClick = () => {
    if (isAuthenticated) {
      router.push('/history');
    } else {
      router.push('/login');
    }
  };

  return (
    <>
      <LeaderboardModal isOpen={isLeaderboardOpen} onClose={() => setIsLeaderboardOpen(false)} />

      {!isRoomPage && (
        <header className="sticky top-0 z-40 border-b px-3 sm:px-6 py-2.5 sm:py-3 bg-white/95 backdrop-blur-md border-[#E8DCD5]">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 sm:gap-4">
            
            {/* Brand Logo & Title */}
            <Link href="/" className="flex items-center gap-2 sm:gap-2.5 group shrink-0">
              <SportsAuctionLogo size="sm" className="group-hover:scale-105 transition-transform" />
              <div className="flex flex-col min-w-0">
                <span className="font-display text-sm min-[360px]:text-base sm:text-xl font-black tracking-wider text-[#292526] leading-none whitespace-nowrap">
                  SPORTS AUCTION
                </span>
                <span className="hidden min-[380px]:block mt-0.5 text-[7px] sm:text-[8.5px] font-bold tracking-[.18em] text-[#D9571E] uppercase whitespace-nowrap">
                  The Bidding Arena
                </span>
              </div>
            </Link>

            {/* Desktop Navigation */}
            <nav className="hidden lg:flex items-center gap-0.5 xl:gap-1.5 text-xs font-semibold text-[#6B6260] bg-[#FFF1E6] border border-[#E8DCD5] rounded-full px-2 xl:px-3 py-1.5">
              <Link
                href="/"
                className={`px-3 xl:px-3.5 py-1 rounded-full transition-all whitespace-nowrap ${
                  pathname === '/'
                    ? 'bg-[#F0782D] text-white font-bold shadow-sm'
                    : 'hover:text-[#292526]'
                }`}
              >
                Home
              </Link>
              <Link
                href="/my-rooms"
                className={`px-3 xl:px-3.5 py-1 rounded-full transition-all whitespace-nowrap ${
                  pathname === '/my-rooms'
                    ? 'bg-[#F0782D] text-white font-bold shadow-sm'
                    : 'hover:text-[#292526]'
                }`}
              >
                My Rooms
              </Link>
              <Link
                href="/history"
                className={`px-3 xl:px-3.5 py-1 rounded-full transition-all whitespace-nowrap ${
                  pathname === '/history'
                    ? 'bg-[#F0782D] text-white font-bold shadow-sm'
                    : 'hover:text-[#292526]'
                }`}
              >
                History
              </Link>
              <button
                type="button"
                onClick={() => setIsLeaderboardOpen(true)}
                className="px-3 xl:px-3.5 py-1 rounded-full transition-all hover:text-[#292526] cursor-pointer whitespace-nowrap"
              >
                Leaderboard
              </button>
              <Link
                href="/stats"
                className={`px-3 xl:px-3.5 py-1 rounded-full transition-all whitespace-nowrap ${
                  pathname === '/stats' ? 'bg-[#F0782D] text-white font-bold shadow-sm' : 'hover:text-[#292526]'
                }`}
              >
                Stats
              </Link>
            </nav>

            {/* Right Controls (Desktop & Mobile) */}
            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              {/* Notification bell: Hidden for logged-out users via NotificationsPopover */}
              <NotificationsPopover />
              <div className="hidden sm:flex items-center gap-1.5">
                <SoundToggle />
              </div>
              <UserNav />
            </div>
          </div>
        </header>
      )}

      {/* Main Content Area with Bottom Padding on Mobile so Fixed Bottom Nav Never Hides Content */}
      <main className={`flex-1 w-full overflow-x-hidden ${!isRoomPage ? 'pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] lg:pb-0' : ''}`}>
        {children}
      </main>

      {/* Footer (Home renders its own full FooterSection) */}
      {!isRoomPage && pathname !== '/' && (
        <footer className="border-t px-4 py-6 text-xs text-floodlight-muted bg-[#211F21] border-white/10 pb-[calc(5rem+env(safe-area-inset-bottom,0px))] lg:pb-6">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
            <div>
              <p className="font-semibold text-floodlight">Sports Auction – The Bidding Arena</p>
              <p className="text-[11px] text-floodlight-subtle mt-1">
                Virtual money only. Unofficial fan game not affiliated with BCCI, IPL, PKL, or any franchise.
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs font-medium">
              <Link href="/legal" className="hover:text-flare transition-colors">Legal & Disclaimer</Link>
              <span className="text-white/20">•</span>
              <Link href="/legal#privacy" className="hover:text-flare transition-colors">Privacy</Link>
              <span className="text-white/20">•</span>
              <Link href="/legal#terms" className="hover:text-flare transition-colors">Terms</Link>
            </div>
          </div>
        </footer>
      )}

      {/* Mobile Fixed Bottom Navigation Bar (Matching Reference Mobile Screen on Right) */}
      {!isRoomPage && (
        <nav
          aria-label="Mobile Bottom Navigation"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-50 bg-white/95 backdrop-blur-xl border-t border-[#E8DCD5] px-2 pt-1 pb-[calc(0.25rem+env(safe-area-inset-bottom,0px))] shadow-[0_-6px_20px_rgba(41,37,38,0.08)]"
        >
          <div className="flex items-center justify-around max-w-md mx-auto">
            {/* 1. Home */}
            <Link
              href="/"
              className={`flex-1 min-h-[44px] flex flex-col items-center justify-center py-1 rounded-xl transition-colors ${
                pathname === '/' ? 'text-[#D9571E] font-bold' : 'text-[#6B6260] hover:text-[#292526]'
              }`}
            >
              <div className={`p-1 rounded-lg ${pathname === '/' ? 'bg-[#FFE6D2]' : ''}`}>
                <Home className="w-5 h-5" />
              </div>
              <span className="text-[10px] mt-0.5">Home</span>
            </Link>

            {/* 2. My Rooms */}
            <Link
              href="/my-rooms"
              className={`flex-1 min-h-[44px] flex flex-col items-center justify-center py-1 rounded-xl transition-colors ${
                pathname === '/my-rooms' ? 'text-[#D9571E] font-bold' : 'text-[#6B6260] hover:text-[#292526]'
              }`}
            >
              <div className={`p-1 rounded-lg ${pathname === '/my-rooms' ? 'bg-[#FFE6D2]' : ''}`}>
                <Users className="w-5 h-5" />
              </div>
              <span className="text-[10px] mt-0.5">My Rooms</span>
            </Link>

            {/* 3. History */}
            <Link
              href="/history"
              className={`flex-1 min-h-[44px] flex flex-col items-center justify-center py-1 rounded-xl transition-colors ${
                pathname === '/history' ? 'text-[#D9571E] font-bold' : 'text-[#6B6260] hover:text-[#292526]'
              }`}
            >
              <div className={`p-1 rounded-lg ${pathname === '/history' ? 'bg-[#FFE6D2]' : ''}`}>
                <HistoryIcon className="w-5 h-5" />
              </div>
              <span className="text-[10px] mt-0.5">History</span>
            </Link>

            {/* 4. Stats */}
            <Link
              href="/stats"
              className={`flex-1 min-h-[44px] flex flex-col items-center justify-center py-1 rounded-xl transition-colors ${
                pathname === '/stats' ? 'text-[#D9571E] font-bold' : 'text-[#6B6260] hover:text-[#292526]'
              }`}
            >
              <div className={`p-1 rounded-lg ${pathname === '/stats' ? 'bg-[#FFE6D2]' : ''}`}>
                <BarChart2 className="w-5 h-5" />
              </div>
              <span className="text-[10px] mt-0.5">Stats</span>
            </Link>

            {/* 5. Profile */}
            <button
              type="button"
              onClick={handleProfileClick}
              className="flex-1 min-h-[44px] flex flex-col items-center justify-center py-1 rounded-xl text-[#6B6260] hover:text-[#292526] transition-colors cursor-pointer"
            >
              <div className="p-1 rounded-lg">
                <User className="w-5 h-5" />
              </div>
              <span className="text-[10px] mt-0.5">Profile</span>
            </button>
          </div>
        </nav>
      )}
    </>
  );
};
