import type { AiAuctionPublicState, AiBotMixMode } from '@/shared/ai-auction';

export interface SavedAiSessionSummary {
  session_id: string;
  share_token: string;
  human_team_name: string;
  bot_count: number;
  phase: string;
  starting_purse: number;
  purse_remaining: number;
  human_rank: number | null;
  human_score: number | null;
  updated_at: number;
}

export interface AiAuctionViewProps {
  // Auth & status
  isAuthenticated: boolean;
  userName: string;
  connected: boolean;
  loading: boolean;
  saving: boolean;
  isShareView: boolean;
  errorMsg: string | null;
  toastMsg: string | null;

  // Setup state
  teamName: string;
  teamColor: string;
  botCount: number;
  startingPurse: number;
  timerSeconds: number;
  botMix: AiBotMixMode;
  setTeamName: (v: string) => void;
  setTeamColor: (v: string) => void;
  setBotCount: (v: number) => void;
  setStartingPurse: (v: number) => void;
  setTimerSeconds: (v: number) => void;
  setBotMix: (v: AiBotMixMode) => void;

  // Active state
  state: AiAuctionPublicState | null;
  savedSessions: SavedAiSessionSummary[];

  // Handlers
  onCreateAndStart: () => void;
  onResumeSaved: (sessionId: string) => void;
  onBidOpening: () => void;
  onBidIncrement: (amount: number) => void;
  onPass: () => void;
  onPause: () => void;
  onResume: () => void;
  onSaveResult: () => void;
  onNewAuction: () => void;
}
