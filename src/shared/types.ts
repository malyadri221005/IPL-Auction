import type { MiniAuctionFinalEvaluation } from './ipl-2027-mini-evaluation';

export type PlayerRole =
  | 'BAT'
  | 'BOWL'
  | 'AR'
  | 'WK'
  | 'Batter'
  | 'Bowler'
  | 'All-Rounder'
  | 'Wicketkeeper'
  | 'Raider'
  | 'Defender'
  | 'RAID'
  | 'DEF'
  | 'Unknown';

export type PlayerTier = 'A' | 'B' | 'C';

export type PlayerCategory =
  | 'Marquee'
  | 'International Star'
  | 'Domestic Proven'
  | 'Emerging Talent';

export type StatVerificationStatus = 'verified' | 'projected' | 'historical_benchmark' | 'unavailable';

export type PlayerDataStatus =
  | 'VERIFIED_DATA'
  | 'PARTIAL_DATA'
  | 'NO_APPEARANCES_IN_2026'
  | 'GENUINE_IPL_DEBUTANT'
  | 'DATA_UNAVAILABLE'
  | 'MAPPING_ERROR'
  | 'VERIFIED'
  | 'PARTIALLY_VERIFIED'
  | 'NO_APPEARANCES_IN_SEASON';

export type ImageVerificationStatus = 'verified' | 'missing' | 'ambiguous' | 'silhouette_placeholder';

export type PlayerImageType = 'REAL' | 'GENERATED_JERSEY' | 'PENDING_REVIEW' | 'MISSING';

export interface ImageInventoryEntry {
  playerId: string;
  playerName: string;
  team?: string;
  dataset: 'IPL_2026_MEGA' | 'PKL_AUCTION' | 'IPL_2027_MINI' | 'IPL_2027_MEGA';
  imageType: PlayerImageType;
  imageFilename: string | null;
  originalSource: string;
  sourceUrl: string | null;
  imageAuthor: string;
  licenseType: string;
  licenseUrl?: string | null;
  rightsStatus: string;
  verificationStatus: string;
  jerseyNumber: number | null;
  fallbackReason: string | null;
  imageWidth: number | null;
  imageHeight: number | null;
  aspectRatio?: string;
  nativeResolution?: string;
  lastVerifiedAt: string;
}

export interface PlayerImageEntry {
  playerId: string;
  playerName: string;
  imagePath: string | null;
  sourceUrl: string | null;
  sourceName: string;
  verificationStatus: ImageVerificationStatus;
  verifiedAt: string;
  imageWidth: number | null;
  imageHeight: number | null;
  isPlaceholder?: boolean;
  requiresManualPhoto?: boolean;
  placeholderReason?: string | null;
}

export interface PlayerStats2026 {
  season: '2026';
  source: string;
  source_url?: string;
  last_updated: string;
  verification_status?: StatVerificationStatus;
  stat_label?: string; // e.g. "Verified IPL Official Archive" or "2026 Projected Performance"
  matches: number;
  innings: number;
  runs: number;
  highest_score: number;
  batting_average: number;
  strike_rate: number;
  fifties: number;
  hundreds: number;
  fours: number;
  sixes: number;
  wickets: number;
  economy_rate: number;
  bowling_average: number;
  best_bowling: string;
  maidens: number;
  dot_balls: number;
  catches: number;
  stumpings: number;
  player_points: number; // 0 - 1000 deterministic player performance points
}

export interface PlayerDatabaseRecord {
  id: string;
  card_text: string | null;
  player_name_from_card: string | null;
  jersey_number: number | null;
  team: string;
  'team code': string;
  player_name: string;
  nationality: string;
  role: string;
  batting_style: string | null;
  bowling_style: string | null;
}

export interface PlayerPerformanceStats {
  matches: number;
  has_stats: boolean;
  status?: PlayerDataStatus;
  source_provenance?: string;
  retrieval_date?: string;
  verification_status?: PlayerDataStatus | StatVerificationStatus;

  // Batting
  innings?: number;
  runs?: number;
  highest_score?: number | string; // e.g. 113 or '113*' (BEST for batters)
  batting_average?: number;
  strike_rate?: number;
  hundreds?: number;
  fifties?: number;
  fours?: number;
  sixes?: number;
  not_outs?: number;
  balls_faced?: number;

  // Bowling
  bowling_innings?: number;
  overs?: number | string;
  balls?: number;
  runs_conceded?: number;
  wickets?: number;
  best_bowling?: string; // BEST (e.g. '5/10', '4/24')
  economy_rate?: number;
  bowling_average?: number;
  bowling_strike_rate?: number;
  four_wickets?: number;
  five_wickets?: number;
  maidens?: number;

  // Wicketkeeping / Fielding
  catches?: number;
  stumpings?: number;
  dismissals?: number;

  // Multi-Source Provenance & Verification Metadata (Phase 2A)
  source_urls?: string[];
  sources_checked?: number;
  source_player_ids?: Record<string, string>;
  seasons_covered?: string;
  unresolved_discrepancies?: string[];
  cross_verification?: {
    source_1: { name: string; url: string; status: string };
    source_2: { name: string; url: string; status: string };
    source_3: { name: string; url: string; status: string };
    agreement_level: 'UNANIMOUS' | 'MAJORITY_RESOLVED' | 'OFFICIAL_SCORECARD_RESOLVED' | 'SINGLE_SOURCE';
  };
}

export interface IplCareerStats extends PlayerPerformanceStats {
  runs?: number;
  strike_rate?: number;
  batting_average?: number;
  has_ipl_career: boolean;
}

export interface IplSeasonStats extends PlayerPerformanceStats {
  season: '2026';
  has_season_stats: boolean;
}

export type Ipl2027DataStatus = 'COMPLETE' | 'PARTIAL' | 'NO_2026_DATA';

export type Ipl2027VerificationConfidence =
  | 'VERIFIED_ONLY'
  | 'VERIFIED_AND_HIGH'
  | 'HIGH_ONLY'
  | 'NONE';

export type Ipl2027DatePrecision =
  | 'exact_match_date'
  | 'tournament_window_end'
  | 'unavailable';

export interface Ipl2027BattingStats {
  matches: number | null;
  innings: number | null;
  not_outs: number | null;
  runs: number | null;
  balls: number | null;
  high_score: string | null;
  average: number | null;
  strike_rate: number | null;
  fifties: number | null;
  hundreds: number | null;
  fours: number | null;
  sixes: number | null;
  ducks: number | null;
}

export interface Ipl2027BowlingStats {
  matches: number | null;
  innings: number | null;
  overs: string | null;
  balls: number | null;
  balls_per_over: number | null;
  overs_basis: string | null;
  maidens: number | null;
  runs_conceded: number | null;
  wickets: number | null;
  average: number | null;
  economy: number | null;
  strike_rate: number | null;
  best: string | null;
  four_w: number | null;
  five_w: number | null;
}

export interface Ipl2027FieldingStats {
  catches: number | null;
  stumpings: number | null;
  run_outs: number | null;
  note?: string | null;
}

export interface Ipl2027CompetitionStats {
  competition: string;
  competition_type: string;
  season: string;
  team: string;
  source_type: 'cricsheet' | 'state_league';
  match_confidence: string;
  verification_status: string;
  source_url: string;
  source_ref?: string | null;
  source_player_id?: string | null;
  first_match_date: string | null;
  last_match_date: string | null;
  date_precision: Ipl2027DatePrecision;
  batting: Ipl2027BattingStats | null;
  bowling: Ipl2027BowlingStats | null;
  fielding: Ipl2027FieldingStats | null;
}

export interface Ipl2027Overall2026Stats {
  batting: Ipl2027BattingStats | null;
  bowling: Ipl2027BowlingStats | null;
  fielding: Ipl2027FieldingStats | null;
}

export interface Ipl2027LastTournamentInfo {
  tournament_name: string;
  competition_type: string;
  season: string;
  team: string;
  last_match_date: string | null;
  first_match_date: string | null;
  date_precision: Ipl2027DatePrecision;
  source_type: 'cricsheet' | 'state_league';
  match_confidence: string;
  verification_status: string;
  source_url: string;
  source_ref?: string | null;
  batting: Ipl2027BattingStats | null;
  bowling: Ipl2027BowlingStats | null;
  fielding: Ipl2027FieldingStats | null;
}

export interface Ipl2027PlayerStatsRecord {
  mini_id: string;
  auction_id: string;
  name: string;
  country: string;
  role: string;
  state_association?: string | null;
  data_status: Ipl2027DataStatus;
  verification_confidence?: Ipl2027VerificationConfidence;
  is_strict_verified?: boolean;
  strict_verified_competitions?: string[];
  high_confidence_competitions?: string[];
  partial_reasons: string[];
  coverage_note: string;
  source_count: number;
  competitions: string[];
  overall_2026: Ipl2027Overall2026Stats | null;
  last_tournament: Ipl2027LastTournamentInfo | null;
  by_competition: Ipl2027CompetitionStats[];
}

export type VoiceModulationStyle = 'intro' | 'closing' | 'sold' | 'unsold';

export interface Player {
  id: string;
  name: string;
  role: PlayerRole;
  country: string;
  home_state: string;
  batting_style: string;
  bowling_style: string;
  base_price: number; // In Rupees, e.g. 2000000 (20L), 20000000 (2 Cr)
  capped: boolean;
  tier: PlayerTier;
  initials: string;

  // Enriched 2026 IPL ecosystem fields
  category: PlayerCategory;
  image_url: string;
  has_photo?: boolean; // true if authentic headshot photograph exists, false if jersey portrait or vector fallback
  image_type?: PlayerImageType;
  photo_source?: string;
  stats_2026: PlayerStats2026;
  ipl_career_stats?: IplCareerStats;
  season_2026_stats?: IplSeasonStats;
  overall_2026_stats?: Ipl2027Overall2026Stats | null;
  last_tournament?: Ipl2027LastTournamentInfo | null;
  ipl_2027_data_status?: Ipl2027DataStatus;
  data_status?: PlayerDataStatus;
  achievements?: string[];
  player_points: number;
  has_verified_stats?: boolean; // true if scored from verified match stats, false if scored from tier baseline estimate

  // Scraped centralized database fields
  card_text?: string | null;
  player_name_from_card?: string | null;
  jersey_number?: number | null;
  team?: string;
  team_code?: string;
  player_name?: string;
  nationality?: string;
  position_detail?: string;
  pkl_stats?: {
    season_12: any;
    career: any;
    data_status: string;
  };
}

export interface FranchiseIdentity {
  id: string;
  name: string;
  short_code: string; // CSK, MI, RCB, etc.
  color: string; // hex
  secondary_color?: string;
}

export type SportType = 'IPL' | 'PKL';

export type AuctionFormat = 'IPL_MEGA' | 'IPL_2027_MINI' | 'PKL';

export type MiniAuctionConfigOrigin =
  | 'VERIFIED_OFFICIAL'
  | 'PENDING_OFFICIAL'
  | 'TEST_ONLY';

export interface MiniAuctionVerifiedRules {
  configOrigin: MiniAuctionConfigOrigin;
  maxSquadSize: number | null;
  minSquadSize: number | null;
  maxOverseasInSquad: number | null;
  maxOverseasInPlayingXI: number | null;
  minBidIncrementsInr: number[] | null;
  minReservePerSlotInr: number | null;
}

export interface MiniAuctionRetainedPlayerInput {
  playerId: string;
  fullName: string;
  role?: PlayerRole;
  country: string;
  retentionPriceInr: number;
  basePriceInr?: number;
  isOverseas?: boolean;
  retentionCategory?: 'RETAINED' | 'TRADED_IN';
}

export interface MiniAuctionFranchiseSetup {
  franchiseId: string;
  initialPurse: number | null;
  retentionExpenditure: number | null;
  remainingPurse?: number | null;
  retentionAdjustmentInr?: number;
  retainedPlayers: MiniAuctionRetainedPlayerInput[];
}

export interface MiniAuctionFranchiseState {
  franchiseId: string;
  name: string;
  shortCode: string;
  color: string;
  secondaryColor?: string;
  logoReference: {
    type: 'component';
    component: 'FranchiseLogo';
    shortCode: string;
  };
  retainedPlayers: BoughtPlayer[];
  auctionPurchases: BoughtPlayer[];
  initialPurse: number | null;
  retentionExpenditure: number | null;
  retentionAdjustmentInr?: number | null;
  remainingPurse: number | null;
  auctionExpenditure: number;
  totalExpenditure: number | null;
  totalSquadSize: number | null;
  occupiedSquadSlots: number | null;
  availableSquadSlots: number | null;
  indianPlayerCount: number;
  overseasPlayerCount: number;
  availableDomesticSlots: number | null;
  availableOverseasSlots: number | null;
  configStatus: MiniAuctionConfigOrigin;
}

export interface MiniAuctionRoomState {
  configOrigin: MiniAuctionConfigOrigin;
  rules: MiniAuctionVerifiedRules;
  franchises: Record<string, MiniAuctionFranchiseState>;
  retainedPlayerIds: string[];
  soldPlayerIds: string[];
  unsoldPlayerIds: string[];
  allowTestPartialLobby?: boolean;
}

export interface MiniAuctionRoomConfigInput {
  configOrigin: MiniAuctionConfigOrigin;
  rules: MiniAuctionVerifiedRules;
  franchiseSetups?: Record<string, MiniAuctionFranchiseSetup>;
  allowTestPartialLobby?: boolean;
}

export type OrderType = 'random' | 'role' | 'base_price' | 'auction_list';

export interface RoomSettings {
  purse: number; // 100_00_00_000 (100 Cr), 125_00_00_000, 150_00_00_000
  squad_size: number; // 15, 20, 25
  timer_seconds: number; // 10, 15, 20
  order_type: OrderType;
  accelerated_round: boolean;
  selected_player_ids: string[];
  sport_type?: SportType;
  auction_format?: AuctionFormat;
  mini_auction_config?: MiniAuctionRoomConfigInput;
}

export interface BoughtPlayer {
  player_id: string;
  player: Player;
  bought_for: number;
  purchase_price?: number;
  timestamp: number;
  is_retained?: boolean;
  retention_price?: number;
  retention_category?: 'RETAINED' | 'TRADED_IN';
  is_overseas?: boolean;
}

export type ParticipationStatus = 'ACTIVE' | 'EXITED' | 'DISQUALIFIED';

export interface Participant {
  id: string; // Unique session token / ID
  socket_id?: string;
  room_code: string;
  display_name: string;
  team_name?: string;
  team_name_normalized?: string;
  team_short_code?: string;
  team_color?: string;
  is_host: boolean;
  is_connected: boolean;
  has_exited?: boolean;
  exited_at?: number | null;
  participation_status?: ParticipationStatus;
  disqualification_reason?: string | null;
  disqualified_at?: number | null;
  last_active: number;
  franchise: FranchiseIdentity | null;
  purse_remaining: number;
  squad: BoughtPlayer[];
  has_withdrawn_current: boolean;

  // Role & Spectator enhancements
  is_spectator?: boolean;
  role?: 'host' | 'manager' | 'spectator';

  // Smart Purse & Squad Composition metrics
  initial_purse?: number;
  retention_expenditure?: number;
  auction_expenditure?: number;
  amount_spent?: number;
  avg_purchase_price?: number;
  spent_by_role?: {
    BAT?: number;
    BOWL?: number;
    AR?: number;
    WK?: number;
    RAID?: number;
    DEF?: number;
    [key: string]: number | undefined;
  };
  role_counts?: {
    BAT?: number;
    BOWL?: number;
    AR?: number;
    WK?: number;
    RAID?: number;
    DEF?: number;
    overseas: number;
    [key: string]: number | undefined;
  };
  squad_shortages?: string[];
  squad_excesses?: string[];
}

export interface Bid {
  id: string;
  player_id: string;
  participant_id: string;
  team_name?: string;
  franchise_name: string;
  franchise_short_code: string;
  franchise_color: string;
  amount: number;
  timestamp: number;
}

export type WorkflowStage =
  | 'lobby'
  | 'main_auction'
  | 'round2_selection'
  | 'unsold_auction'
  | 'trading_window'
  | 'squad_evaluation'
  | 'playing_xi_selection'
  | 'playing_xi_evaluation'
  | 'championship_recap';

export type AuctionPhase =
  | 'lobby'
  | 'starting'
  | 'announcing'
  | 'bidding'
  | 'elite_challenge'
  | 'paused'
  | 'sold'
  | 'unsold'
  | 'round_break'
  | 'round2_selection'
  | 'accelerated'
  | 'unsold_round'
  | 'trading'
  | 'evaluation'
  | 'playing_xi'
  | 'completed'
  | 'terminated';

export type EliteBidChallengeStatus =
  | 'OPEN'
  | 'TIE_BREAKER'
  | 'REVEALED'
  | 'SETTLED'
  | 'RESUMED';

export type EliteBidSubmissionType = 'FINAL_OFFER' | 'PASS';

export interface EliteBidSubmissionRecord {
  participant_id: string;
  franchise_id: string | null;
  franchise_name: string;
  franchise_code: string;
  franchise_color: string;
  round_number: number;
  submission_type: EliteBidSubmissionType;
  amount: number | null;
  is_valid: boolean;
  submitted_at: number;
}

export interface EliteBidChallengeResultRow {
  participant_id: string;
  franchise_name: string;
  franchise_code: string;
  franchise_color: string;
  submission_type: EliteBidSubmissionType;
  amount: number | null;
  is_valid: boolean;
  invalid_reason?: string;
  is_winner: boolean;
  is_tied: boolean;
  auto_passed: boolean;
}

export interface EliteBidChallengeServerState {
  challenge_id: string;
  room_code: string;
  player_id: string;
  player: Player;
  status: EliteBidChallengeStatus;
  trigger_live_bid: number;
  original_bidder_id: string | null;
  floor_bid: number;
  tie_breaker_round: number;
  started_at: number;
  deadline_at: number;
  duration_ms: number;
  eligible_participant_ids: string[];
  submissions: Record<string, EliteBidSubmissionRecord>;
  round_history: Array<{
    round_number: number;
    floor_bid: number;
    results: EliteBidChallengeResultRow[];
    closed_at: number;
  }>;
  results?: EliteBidChallengeResultRow[];
  winner_participant_id: string | null;
  winner_franchise_name: string | null;
  winner_franchise_code: string | null;
  winner_franchise_color: string | null;
  winning_amount: number | null;
  resolution_reason: string | null;
  tied_franchise_codes?: string[];
  resolved_at?: number | null;
}

export interface EliteBidChallengePublicState {
  challenge_id: string;
  room_code: string;
  player_id: string;
  player: Player;
  status: EliteBidChallengeStatus;
  trigger_live_bid: number;
  original_bidder_id: string | null;
  floor_bid: number;
  tie_breaker_round: number;
  started_at: number;
  deadline_at: number;
  duration_ms: number;
  server_time: number;
  eligible_participant_ids: string[];
  total_eligible_count: number;
  responded_count: number;
  is_viewer_eligible: boolean;
  my_submission: {
    submission_type: EliteBidSubmissionType;
    amount: number | null;
    submitted_at: number;
    can_edit: boolean;
  } | null;
  results: EliteBidChallengeResultRow[] | null;
  winner_participant_id: string | null;
  winner_franchise_name: string | null;
  winner_franchise_code: string | null;
  winner_franchise_color: string | null;
  winning_amount: number | null;
  resolution_reason: string | null;
  tied_franchise_codes: string[];
}

export interface Round2FranchiseSelectionEntry {
  participant_id: string;
  franchise_id: string;
  franchise_name: string;
  franchise_short_code: string;
  franchise_color: string;
  manager_name: string;
  selected_player_ids: string[];
  selected_count: number;
  is_confirmed: boolean;
  confirmed_at: number | null;
}

export interface Round2SelectionSummary {
  is_open: boolean;
  eligible_unsold_players: Player[];
  selections: Round2FranchiseSelectionEntry[];
  total_participating_franchises: number;
  confirmed_count: number;
  pending_count: number;
  pending_franchises: Array<{
    participant_id: string;
    franchise_id: string;
    franchise_name: string;
    franchise_short_code: string;
    manager_name: string;
  }>;
  total_nominations: number;
  total_unique_players: number;
  unique_selected_player_ids: string[];
  all_confirmed: boolean;
  can_start_round2: boolean;
  all_zero_selected: boolean;
}

export interface AuctionTerminatedPayload {
  roomCode: string;
  reason: string;
  terminatedAt: number;
  message: string;
  sportType?: SportType;
  participants?: Participant[];
}

export interface AuctionState {
  room_code: string;
  phase: AuctionPhase;
  stage?: WorkflowStage;
  round_number: number; // 1 = Main, 2 = Accelerated / Unsold
  round1_completed?: boolean;
  round2_selection_completed?: boolean;
  round2_completed?: boolean;
  round2_selection?: Round2SelectionSummary | null;
  trading_started?: boolean;
  trading_completed?: boolean;
  current_player_index: number;
  current_player: Player | null;
  current_category?: string; // Authoritative active category: 'BATTERS' | 'BOWLERS' | 'ALL-ROUNDERS' | 'WICKET KEEPERS'
  upcoming_players?: Player[];
  current_bid: number;
  current_bidder_id: string | null;
  timer_seconds: number;
  timer_ends_at: number; // Server epoch timestamp ms
  server_time: number; // Current server epoch ms for drift calculation
  bids: Bid[]; // Recent bids (up to last 10)
  withdrawn_participant_ids: string[];
  pass_count?: number;
  total_eligible_passers?: number;
  passed_participant_ids?: string[];
  total_pool_count: number;
  remaining_pool_count: number;
  sold_count: number;
  unsold_count: number;
  is_paused: boolean;
  pause_remaining_ms?: number;
  auction_started_at?: number | null;

  // Announcement sequence & timing (authoritative server-controlled)
  announcement_text?: string;
  announcement_duration_ms?: number;
  announcement_started_at?: number;
  announcement_ends_at?: number;
  bidding_started_at?: number;

  // Stage countdown & trading timers
  stage_duration_seconds?: number;
  stage_ends_at?: number;
  active_trades_count?: number;

  // Elite Bid Challenge (IPL Mega Auction ONLY, strictly privacy-sanitized per viewer)
  elite_challenge?: EliteBidChallengePublicState | null;

  // Automatic termination metadata
  status?: string;
  termination_reason?: string | null;
  terminated_at?: number | null;
  terminated_by_system?: boolean;
  termination_message?: string | null;
}

export interface ChatMessage {
  id: string;
  participant_id: string;
  display_name: string;
  franchise_short_code?: string;
  franchise_color?: string;
  message: string;
  timestamp: number;
}

export interface CommentaryEvent {
  id: string;
  room_code: string;
  text: string;
  type: 'bid' | 'bidding_war' | 'sold' | 'unsold' | 'record' | 'trade' | 'stage';
  timestamp: number;
}

export interface Reaction {
  id: string;
  participant_id: string;
  display_name: string;
  franchise_color: string;
  emoji: '🔥' | '😂' | '👏' | '😮' | '❤️' | '🥵' | '😱' | '💰' | string;
  timestamp: number;
}

export interface Award {
  id: string;
  title: string;
  description: string;
  winner_name: string;
  franchise_short_code: string;
  franchise_color: string;
  value_highlight: string;
}

export interface TeamScoreBreakdown {
  participant_id: string;
  display_name: string;
  franchise: FranchiseIdentity;
  total_score: number; // 0 - 100
  role_balance_score: number; // 0 - 40
  completeness_score: number; // 0 - 30
  value_score: number; // 0 - 30
  players_count: number;
  total_spent: number;
  purse_remaining: number;
  squad: BoughtPlayer[];
  rank: number;

  // 5-Pillar Detailed Scoring Extensions
  individual_performance_score?: number; // 0 - 40
  batting_strength_score?: number; // 0 - 20
  bowling_strength_score?: number; // 0 - 20
  allrounder_strength_score?: number; // 0 - 10
  squad_balance_score?: number; // 0 - 10
  strengths?: string[];
  weaknesses?: string[];
  scoring_version?: string;
}

export interface ManagerScoreBreakdown {
  participant_id: string;
  display_name: string;
  franchise: FranchiseIdentity;
  total_manager_score: number; // 0 - 100
  purse_efficiency_score: number; // 0 - 25
  value_for_money_score: number; // 0 - 30
  trade_quality_score: number; // 0 - 20
  squad_strength_score: number; // 0 - 25
  rank: number;
  efficiency_details: {
    purse_spent: number;
    purse_remaining: number;
    savings_ratio: number;
    reserve_maintained: boolean;
  };
  bargain_picks: {
    player_name: string;
    paid: number;
    benchmark: number;
    surplus: number;
  }[];
  trade_impact: {
    trades_count: number;
    net_points_diff: number;
  };
}

export interface TradeOffer {
  id: string;
  room_code: string;
  sender_id: string;
  sender_name: string;
  sender_franchise: FranchiseIdentity;
  receiver_id: string;
  receiver_name: string;
  receiver_franchise: FranchiseIdentity;
  offered_player: Player;
  requested_player: Player;
  status: 'pending' | 'accepted' | 'rejected' | 'countered' | 'cancelled';
  counter_player?: Player;
  timestamp: number;
}

export interface TradeTransaction {
  id: string;
  room_code: string;
  team_a_name: string;
  team_a_short: string;
  player_a: Player;
  team_b_name: string;
  team_b_short: string;
  player_b: Player;
  timestamp: number;
}

export interface PlayingXISubmission {
  participant_id: string;
  display_name: string;
  franchise: FranchiseIdentity;
  players: Player[]; // exactly 11 players
  batting_order: string[]; // 11 player ids in 1-11 sequence
  wicketkeeper_id: string;
  captain_id?: string;
  substitutes: Player[];
  is_submitted: boolean;
  is_locked?: boolean;
  score?: number;
  breakdown?: PlayingXIScoreBreakdown;
}

export interface PlayingXIScoreBreakdown {
  participant_id: string;
  display_name: string;
  franchise: FranchiseIdentity;
  total_score: number; // 0 - 100
  batting_score: number; // 0 - 30
  bowling_score: number; // 0 - 30
  allrounder_score: number; // 0 - 20
  balance_score: number; // 0 - 20
  rank: number;
  strengths: string[];
  weaknesses: string[];
  openers_rating: number;
  middle_order_rating: number;
  finishers_rating: number;
  pace_spin_ratio: string;
  overseas_count: number;
}

export interface SeasonRecap {
  total_spent: number;
  players_sold: number;
  unsold_players_count: number;
  highest_purchase: {
    player: Player;
    price: number;
    franchise: FranchiseIdentity;
  } | null;
  best_bargain: {
    player: Player;
    price: number;
    franchise: FranchiseIdentity;
    surplus: number;
  } | null;
  highest_spending_team: {
    franchise: FranchiseIdentity;
    spent: number;
  } | null;
  total_trades_completed: number;
  champion_team: FranchiseIdentity | null;
}

export interface AuctionResults {
  room_code: string;
  completed_at: number;
  sport_type?: SportType;
  auction_format?: AuctionFormat;
  current_stage?: WorkflowStage;
  mini_evaluation?: MiniAuctionFinalEvaluation | null;
  awards: Award[];
  leaderboard: TeamScoreBreakdown[];
  manager_leaderboard?: ManagerScoreBreakdown[];
  playing_xi_leaderboard?: PlayingXIScoreBreakdown[];
  playing_xi_submissions?: PlayingXISubmission[];
  trades?: TradeTransaction[];
  total_players_auctioned: number;
  total_money_spent: number;
  most_expensive_player: {
    player: Player;
    price: number;
    team: FranchiseIdentity;
  } | null;
  biggest_bidding_war: {
    player: Player;
    bids_count: number;
    final_price: number;
    team: FranchiseIdentity;
  } | null;
  season_recap?: SeasonRecap;
}

// Client to Server Events
export interface ClientToServerEvents {
  room_join: (data: { room_code: string; display_name: string; session_id: string; is_spectator?: boolean }) => void;
  room_leave: (data: { room_code: string; session_id: string }) => void;
  franchise_pick: (data: { room_code: string; session_id: string; franchise: FranchiseIdentity }) => void;
  settings_update: (data: { room_code: string; session_id: string; settings: Partial<RoomSettings> }) => void;
  start_auction: (data: { room_code: string; session_id: string }) => void;
  place_bid: (data: {
    room_code: string;
    session_id: string;
    increment?: number;
    amount?: number;
    is_explicit_amount?: boolean;
    is_custom?: boolean;
  }) => void;
  withdraw_bid: (data: { room_code: string; session_id: string }) => void;
  pass_player: (data: { room_code: string; session_id: string }) => void;
  host_pause: (data: { room_code: string; session_id: string }) => void;
  host_resume: (data: { room_code: string; session_id: string }) => void;
  host_skip: (data: { room_code: string; session_id: string }) => void;
  host_end_round: (data: { room_code: string; session_id: string }) => void;
  host_end_auction: (data: { room_code: string; session_id: string }) => void;
  host_kick: (data: { room_code: string; session_id: string; target_participant_id: string }) => void;
  host_transfer: (data: { room_code: string; session_id: string; new_host_participant_id: string }) => void;
  send_chat: (data: { room_code: string; session_id: string; message: string }) => void;
  send_reaction: (data: { room_code: string; session_id: string; emoji: Reaction['emoji'] }) => void;
  request_sync: (data: { room_code: string; session_id: string }) => void;
  request_next_player: (data: { room_code: string; session_id: string }) => void;

  // New Workflow Events
  stage_change: (data: { room_code: string; session_id: string; stage: WorkflowStage; duration_seconds?: number }) => void;
  toggle_spectator: (data: { room_code: string; session_id: string; is_spectator: boolean }) => void;
  unsold_pool_configure: (data: { room_code: string; session_id: string; player_ids: string[]; order_type?: OrderType }) => void;
  round2_selection_update: (data: { room_code: string; session_id: string; player_ids: string[] }) => void;
  round2_selection_confirm: (data: { room_code: string; session_id: string; player_ids?: string[] }) => void;
  round2_start_accelerated: (data: { room_code: string; session_id: string; order_type?: OrderType }) => void;
  round2_skip_to_evaluation: (data: { room_code: string; session_id: string }) => void;
  trade_propose: (data: { room_code: string; session_id: string; target_participant_id: string; offered_player_id: string; requested_player_id: string }) => void;
  trade_respond: (data: { room_code: string; session_id: string; trade_id: string; action: 'accept' | 'reject' | 'counter'; counter_player_id?: string }) => void;
  trade_cancel: (data: { room_code: string; session_id: string; trade_id: string }) => void;
  playing_xi_save_draft: (data: { room_code: string; session_id: string; submission: Partial<PlayingXISubmission> }) => void;
  playing_xi_submit: (data: { room_code: string; session_id: string; submission: PlayingXISubmission }) => void;

  // Custom Team Identity & Announcement Events
  set_team_name: (data: { room_code: string; session_id: string; team_name: string; team_color?: string }) => void;
  announcement_completed: (data: { room_code: string; session_id: string; player_id: string }) => void;

  // Elite Bid Challenge Events (IPL Mega Auction ONLY)
  elite_offer_submit: (data: { room_code: string; session_id: string; amount: number }) => void;
  elite_pass_submit: (data: { room_code: string; session_id: string }) => void;
  elite_challenge_sync: (data: { room_code: string; session_id: string }) => void;
}

// Server to Client Events
export interface ServerToClientEvents {
  state_sync: (payload: {
    room_code: string;
    room_name?: string;
    settings: RoomSettings;
    participants: Participant[];
    auction_state: AuctionState;
    mini_auction_state?: MiniAuctionRoomState | null;
    mini_lobby_capacity?: {
      manager_count: number;
      max_managers: number;
      claimed_franchises_count: number;
      available_franchises_count: number;
      is_full: boolean;
    } | null;
    results?: AuctionResults | null;
    trades?: TradeTransaction[];
    pending_trade_offers?: TradeOffer[];
    playing_xi_submissions?: PlayingXISubmission[];
    commentary?: CommentaryEvent[];
  }) => void;
  error_message: (payload: { message: string; code?: string }) => void;
  bid_success: (payload: { bid: Bid; auction_state: AuctionState }) => void;
  bid_rejected: (payload: { reason: string; bid_amount?: number }) => void;
  withdraw_success: (payload: { participant_id: string }) => void;
  pass_updated: (payload: {
    pass_count: number;
    total_eligible: number;
    passed_participant_ids: string[];
  }) => void;
  player_sold: (payload: {
    player: Player;
    winner: Participant;
    price: number;
    auction_state: AuctionState;
  }) => void;
  player_unsold: (payload: {
    player: Player;
    auction_state: AuctionState;
  }) => void;
  next_player: (payload: {
    player: Player;
    auction_state: AuctionState;
  }) => void;
  bidding_started: (payload: {
    player: Player;
    timer_ends_at: number;
    timer_seconds: number;
    auction_state: AuctionState;
  }) => void;
  team_name_updated: (payload: {
    session_id: string;
    team_name: string;
    team_short_code: string;
    team_color: string;
  }) => void;
  timer_tick: (payload: {
    timer_remaining: number;
    server_time: number;
  }) => void;
  auction_closing_warning: (payload: {
    timer_remaining: number;
    highest_bidder_team?: string | null;
    highest_bidder_short_code?: string | null;
    current_bid: number;
    player_name?: string | null;
  }) => void;
  new_chat: (message: ChatMessage) => void;
  new_reaction: (reaction: Reaction) => void;
  participant_joined: (participant: Participant) => void;
  participant_left: (participant_id: string) => void;
  host_changed: (new_host_id: string) => void;
  auction_paused: () => void;
  auction_resumed: (timer_ends_at: number) => void;
  auction_ended: (results: AuctionResults) => void;
  auction_terminated: (payload: AuctionTerminatedPayload) => void;
  kicked: (reason: string) => void;

  // New Workflow Broadcasts
  stage_transitioned: (payload: { stage: WorkflowStage; auction_state: AuctionState }) => void;
  round2_selection_updated: (summary: Round2SelectionSummary) => void;
  commentary_broadcast: (commentary: CommentaryEvent) => void;
  trade_offer_received: (offer: TradeOffer) => void;
  trade_offer_updated: (offer: TradeOffer) => void;
  trade_executed: (payload: { trade: TradeTransaction; team_a_squad: BoughtPlayer[]; team_b_squad: BoughtPlayer[] }) => void;
  playing_xi_updated: (submission: PlayingXISubmission) => void;

  // Elite Bid Challenge Events (IPL Mega Auction ONLY)
  elite_challenge_opened: (state: EliteBidChallengePublicState) => void;
  elite_challenge_state_sync: (state: EliteBidChallengePublicState | null) => void;
  elite_challenge_submission_ack: (payload: {
    challenge_id: string;
    submission_type: EliteBidSubmissionType;
    amount: number | null;
    submitted_at: number;
    state: EliteBidChallengePublicState;
  }) => void;
  elite_challenge_status_updated: (payload: {
    challenge_id: string;
    responded_count: number;
    total_eligible_count: number;
    server_time: number;
  }) => void;
  elite_challenge_tick: (payload: {
    challenge_id: string;
    remaining_ms: number;
    remaining_seconds: number;
    server_time: number;
  }) => void;
  elite_challenge_closed: (payload: {
    challenge_id: string;
    player_id: string;
    closed_at: number;
  }) => void;
  elite_challenge_results: (state: EliteBidChallengePublicState) => void;
  elite_challenge_winner: (payload: {
    challenge_id: string;
    player: Player;
    winner: Participant;
    amount: number;
    results: EliteBidChallengeResultRow[];
  }) => void;
  elite_challenge_tie_breaker: (state: EliteBidChallengePublicState) => void;
  elite_challenge_resumed: (payload: {
    challenge_id: string;
    player_id: string;
    original_bid: number;
    original_bidder_id: string | null;
    reason: string;
    auction_state: AuctionState;
  }) => void;
}

