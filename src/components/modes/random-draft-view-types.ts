import type { DraftPhase, RandomDraftPublicState } from '@/shared/random-draft';

export interface SavedDraftSummary {
  session_id: string;
  share_token: string;
  team_name: string;
  phase: DraftPhase;
  starting_purse: number;
  purse_remaining: number;
  skips_used: number;
  score: number | null;
  grade: string | null;
  updated_at: number;
}

export interface RandomDraftViewProps {
  isAuthenticated: boolean;
  userName: string;
  loading: boolean;
  acting: boolean;
  saving: boolean;
  isShareView: boolean;
  errorMsg: string | null;
  toastMsg: string | null;

  teamName: string;
  startingPurse: number;
  setTeamName: (v: string) => void;
  setStartingPurse: (v: number) => void;

  state: RandomDraftPublicState | null;
  savedDrafts: SavedDraftSummary[];

  onStart: () => void;
  onPick: () => void;
  onSkip: () => void;
  onSaveResult: () => void;
  onResumeSaved: (sessionId: string) => void;
  onRestart: () => void;
}
