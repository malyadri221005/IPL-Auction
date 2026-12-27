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
import { ThemeToggle } from '@/components/ThemeToggle';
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
        <header className="sticky top-0 z-40 border-b px-3 sm:px-6 py-2.5 sm:py-3 bg-[#08090B]/95 backdrop-blur-md border-white/10">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 sm:gap-4">
            
            {/* Brand Logo & Title */}
            <Link href="/" className="flex items-center gap-2 sm:gap-2.5 group shrink-0">
              <SportsAuctionLogo size="sm" className="group-hover:scale-105 transition-transform" />
              <div className="flex flex-col min-w-0">
                <span className="font-display text-sm min-[360px]:text-base sm:text-xl font-black tracking-wider text-floodlight leading-none whitespace-nowrap">
                  SPORTS AUCTION
                </span>
                <span className="hidden min-[380px]:block mt-0.5 text-[7px] sm:text-[8.5px] font-bold tracking-[.18em] text-flare uppercase whitespace-nowrap">
                  The Bidding Arena
                </span>
              </div>
            </Link>

            {/* Desktop Navigation (Matching reference image center pills) */}
            <nav className="hidden lg:flex items-center gap-0.5 xl:gap-1.5 text-xs font-semibold text-floodlight-muted bg-white/[0.03] border border-white/10 rounded-full px-2 xl:px-3 py-1.5 backdrop-blur-sm">
              <Link
                href="/"
                className={`flex items-center gap-1.5 px-2.5 xl:px-3.5 py-1 rounded-full transition-all whitespace-nowrap ${
                  pathname === '/'
                    ? 'bg-amber-400/20 text-amber-300 font-bold border border-amber-400/30 shadow-sm'
                    : 'hover:text-flare'
                }`}
              >
                <Home className="w-3.5 h-3.5" />
                <span>Home</span>
              </Link>
              <Link
                href="/my-rooms"
                className={`flex items-center gap-1.5 px-2.5 xl:px-3.5 py-1 rounded-full transition-all whitespace-nowrap ${
                  pathname === '/my-rooms'
                    ? 'bg-amber-400/20 text-amber-300 font-bold border border-amber-400/30 shadow-sm'
                    : 'hover:text-flare'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>My Rooms</span>
              </Link>
              <Link
                href="/history"
                className={`flex items-center gap-1.5 px-2.5 xl:px-3.5 py-1 rounded-full transition-all whitespace-nowrap ${
                  pathname === '/history'
                    ? 'bg-amber-400/20 text-amber-300 font-bold border border-amber-400/30 shadow-sm'
                    : 'hover:text-flare'
                }`}
              >
                <HistoryIcon className="w-3.5 h-3.5" />
                <span>History</span>
              </Link>
              <button
                type="button"
                onClick={() => setIsLeaderboardOpen(true)}
                className="flex items-center gap-1.5 px-2.5 xl:px-3 py-1 rounded-full transition-all hover:text-flare cursor-pointer whitespace-nowrap"
              >
                <Trophy className="w-3.5 h-3.5 text-amber-400" />
                <span>Leaderboard</span>
              </button>
              <Link
                href="/stats"
                className={`flex items-center gap-1.5 px-2.5 xl:px-3 py-1 rounded-full transition-all hover:text-flare whitespace-nowrap ${
                  pathname === '/stats' ? 'text-amber-400 font-semibold bg-white/5' : ''
                }`}
              >
                <BarChart2 className="w-3.5 h-3.5" />
                <span>Stats</span>
              </Link>
            </nav>

            {/* Right Controls (Desktop & Mobile) */}
            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              {/* Notification bell: Hidden for logged-out users via NotificationsPopover */}
              <NotificationsPopover />
              <div className="hidden sm:flex items-center gap-1.5">
                <SoundToggle />
                <ThemeToggle />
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

      {/* Footer */}
      {!isRoomPage && (
        <footer className="border-t px-4 py-6 text-xs text-floodlight-muted bg-[#08090B] border-white/10 pb-[calc(5rem+env(safe-area-inset-bottom,0px))] lg:pb-6">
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
          className="lg:hidden fixed bottom-0 left-0 right-0 z-50 bg-[#0B0C0F]/95 backdrop-blur-xl border-t border-white/10 px-2 pt-1 pb-[calc(0.25rem+env(safe-area-inset-bottom,0px))] shadow-[0_-10px_25px_rgba(0,0,0,0.7)]"
        >
          <div className="flex items-center justify-around max-w-md mx-auto">
            {/* 1. Home */}
            <Link
              href="/"
              className={`flex-1 min-h-[44px] flex flex-col items-center justify-center py-1 rounded-xl transition-colors ${
                pathname === '/' ? 'text-amber-300 font-bold' : 'text-floodlight-muted hover:text-white'
              }`}
            >
              <div className={`p-1 rounded-lg ${pathname === '/' ? 'bg-amber-400/15' : ''}`}>
                <Home className="w-5 h-5" />
              </div>
              <span className="text-[10px] mt-0.5">Home</span>
            </Link>

            {/* 2. My Rooms */}
            <Link
              href="/my-rooms"
              className={`flex-1 min-h-[44px] flex flex-col items-center justify-center py-1 rounded-xl transition-colors ${
                pathname === '/my-rooms' ? 'text-amber-300 font-bold' : 'text-floodlight-muted hover:text-white'
              }`}
            >
              <div className={`p-1 rounded-lg ${pathname === '/my-rooms' ? 'bg-amber-400/15' : ''}`}>
                <Users className="w-5 h-5" />
              </div>
              <span className="text-[10px] mt-0.5">My Rooms</span>
            </Link>

            {/* 3. History */}
            <Link
              href="/history"
              className={`flex-1 min-h-[44px] flex flex-col items-center justify-center py-1 rounded-xl transition-colors ${
                pathname === '/history' ? 'text-amber-300 font-bold' : 'text-floodlight-muted hover:text-white'
              }`}
            >
              <div className={`p-1 rounded-lg ${pathname === '/history' ? 'bg-amber-400/15' : ''}`}>
                <HistoryIcon className="w-5 h-5" />
              </div>
              <span className="text-[10px] mt-0.5">History</span>
            </Link>

            {/* 4. Stats */}
            <Link
              href="/stats"
              className={`flex-1 min-h-[44px] flex flex-col items-center justify-center py-1 rounded-xl transition-colors ${
                pathname === '/stats' ? 'text-amber-400 font-semibold' : 'text-floodlight-muted hover:text-white'
              }`}
            >
              <div className="p-1 rounded-lg">
                <BarChart2 className="w-5 h-5" />
              </div>
              <span className="text-[10px] mt-0.5">Stats</span>
            </Link>

            {/* 5. Profile */}
            <button
              type="button"
              onClick={handleProfileClick}
              className="flex-1 min-h-[44px] flex flex-col items-center justify-center py-1 rounded-xl text-floodlight-muted hover:text-white transition-colors cursor-pointer"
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
