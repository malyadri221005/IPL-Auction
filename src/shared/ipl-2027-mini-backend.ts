import {
  AuctionFormat,
  AuctionState,
  BoughtPlayer,
  MiniAuctionConfigOrigin,
  MiniAuctionFranchiseSetup,
  MiniAuctionFranchiseState,
  MiniAuctionRetainedPlayerInput,
  MiniAuctionRoomConfigInput,
  MiniAuctionRoomState,
  MiniAuctionVerifiedRules,
  Participant,
  Player,
  SportType,
} from './types';
import {
  IPL_2027_MINI_FRANCHISES,
  IPL_2027_MINI_PLAYERS,
  IPL_2027_MINI_SOURCE_PDF,
  adaptMini2027RecordToPlayer,
} from './ipl-2027-mini-data';
import {
  IPL_2027_INITIAL_PURSE_INR,
  IPL_2027_OFFICIAL_RETENTIONS,
  validateIpl2027RetentionDataset,
} from './ipl-2027-retention-data';
import { formatCurrency, MAX_MINI_AUCTION_MANAGERS } from './constants';

const OFFICIAL_MINI_FRANCHISE_MAP = new Map(
  IPL_2027_MINI_FRANCHISES.map(f => [f.franchiseId.toLowerCase(), f])
);

const OFFICIAL_MINI_FRANCHISE_BY_CODE = new Map(
  IPL_2027_MINI_FRANCHISES.map(f => [f.shortCode.toUpperCase(), f])
);

function normalizePlayerNameKey(name: string): string {
  return (name || '').trim().toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ');
}

export function isPlayerOverseas(player: { country?: string; nationality?: string }): boolean {
  const c = (player.country || player.nationality || 'India').trim();
  return c.toLowerCase() !== 'india';
}

/**
 * Resolves the authoritative AuctionFormat strictly from explicit format/sport metadata
 * and room-level legacy attributes — NEVER from player IDs or player names.
 */
export function resolveRoomAuctionFormat(input: {
  roomSportType?: string | null;
  settingsSportType?: SportType | null;
  settingsAuctionFormat?: AuctionFormat | null;
  roomCode?: string | null;
  legacySport?: string | null;
  legacySeason?: string | null;
}): AuctionFormat {
  const {
    roomSportType,
    settingsSportType,
    settingsAuctionFormat,
    roomCode,
    legacySport,
    legacySeason,
  } = input;

  if (
    settingsAuctionFormat === 'PKL' ||
    settingsSportType === 'PKL' ||
    roomSportType === 'PKL' ||
    legacySport === 'pkl' ||
    (typeof legacySeason === 'string' && legacySeason.includes('Season')) ||
    (typeof roomCode === 'string' &&
      roomCode.toUpperCase().startsWith('K') &&
      settingsAuctionFormat !== 'IPL_MEGA' &&
      settingsAuctionFormat !== 'IPL_2027_MINI')
  ) {
    return 'PKL';
  }

  if (settingsAuctionFormat === 'IPL_2027_MINI') {
    return 'IPL_2027_MINI';
  }

  return 'IPL_MEGA';
}

export function isValidMiniAuctionFranchise(
  franchiseIdOrCode: string | null | undefined
): boolean {
  if (!franchiseIdOrCode) return false;
  const trimmed = franchiseIdOrCode.trim();
  return (
    OFFICIAL_MINI_FRANCHISE_MAP.has(trimmed.toLowerCase()) ||
    OFFICIAL_MINI_FRANCHISE_BY_CODE.has(trimmed.toUpperCase())
  );
}

export function getOfficialMiniFranchise(franchiseIdOrCode: string | null | undefined) {
  if (!franchiseIdOrCode) return undefined;
  const trimmed = franchiseIdOrCode.trim();
  return (
    OFFICIAL_MINI_FRANCHISE_MAP.get(trimmed.toLowerCase()) ||
    OFFICIAL_MINI_FRANCHISE_BY_CODE.get(trimmed.toUpperCase())
  );
}

export function isActiveMiniAuctionManager(participant: Participant): boolean {
  return (
    !participant.is_spectator &&
    participant.role !== 'spectator' &&
    !participant.has_exited &&
    participant.participation_status !== 'EXITED' &&
    participant.participation_status !== 'DISQUALIFIED'
  );
}

export function countActiveMiniAuctionManagers(participants: Iterable<Participant>): number {
  let count = 0;
  for (const p of participants) {
    if (isActiveMiniAuctionManager(p)) {
      count += 1;
    }
  }
  return count;
}

export function getMiniAuctionLobbyCapacity(participants: Iterable<Participant>) {
  const list = Array.from(participants);
  const managerCount = countActiveMiniAuctionManagers(list);
  const claimedIds = new Set<string>();
  for (const p of list) {
    if (!isActiveMiniAuctionManager(p)) continue;
    const official = getOfficialMiniFranchise(p.franchise?.id || p.franchise?.short_code);
    if (official) {
      claimedIds.add(official.franchiseId);
    }
  }
  const claimedCount = claimedIds.size;
  return {
    manager_count: managerCount,
    max_managers: MAX_MINI_AUCTION_MANAGERS,
    claimed_franchises_count: claimedCount,
    available_franchises_count: Math.max(0, MAX_MINI_AUCTION_MANAGERS - claimedCount),
    is_full: managerCount >= MAX_MINI_AUCTION_MANAGERS || claimedCount >= MAX_MINI_AUCTION_MANAGERS,
  };
}

/**
 * Creates a clean pending Mini Auction state using the 10-franchise registry.
 * Marks all unverified retention, purse, and squad slot fields as null/pending.
 */
export function createPendingMiniAuctionState(): MiniAuctionRoomState {
  const franchises: Record<string, MiniAuctionFranchiseState> = {};

  for (const f of IPL_2027_MINI_FRANCHISES) {
    franchises[f.franchiseId] = {
      franchiseId: f.franchiseId,
      name: f.name,
      shortCode: f.shortCode,
      color: f.color,
      secondaryColor: f.secondaryColor,
      logoReference: { ...f.logoReference },
      retainedPlayers: [],
      auctionPurchases: [],
      initialPurse: null,
      retentionExpenditure: null,
      retentionAdjustmentInr: null,
      remainingPurse: null,
      auctionExpenditure: 0,
      totalExpenditure: null,
      totalSquadSize: null,
      occupiedSquadSlots: null,
      availableSquadSlots: null,
      indianPlayerCount: 0,
      overseasPlayerCount: 0,
      availableDomesticSlots: null,
      availableOverseasSlots: null,
      configStatus: 'PENDING_OFFICIAL',
    };
  }

  return {
    configOrigin: 'PENDING_OFFICIAL',
    rules: {
      configOrigin: 'PENDING_OFFICIAL',
      maxSquadSize: null,
      minSquadSize: null,
      maxOverseasInSquad: null,
      maxOverseasInPlayingXI: null,
      minBidIncrementsInr: null,
      minReservePerSlotInr: null,
    },
    franchises,
    retainedPlayerIds: [],
    soldPlayerIds: [],
    unsoldPlayerIds: [],
  };
}

/**
 * Builds a local Mini Auction configuration from the verified official retention dataset.
 */
export function createLocalDevMiniAuctionConfig(): MiniAuctionRoomConfigInput {
  const datasetErrors = validateIpl2027RetentionDataset();
  if (datasetErrors.length > 0) {
    throw new Error(`Invalid IPL 2027 retention dataset: ${datasetErrors.join(' ')}`);
  }

  const franchiseSetups: Record<string, MiniAuctionFranchiseSetup> = {};
  for (const f of IPL_2027_OFFICIAL_RETENTIONS) {
    franchiseSetups[f.franchiseId] = {
      franchiseId: f.franchiseId,
      initialPurse: IPL_2027_INITIAL_PURSE_INR,
      retentionExpenditure: null,
      retentionAdjustmentInr: f.retentionAdjustmentInr,
      retainedPlayers: f.retainedPlayers.map(player => ({
        playerId: player.playerId,
        fullName: player.fullName,
        role: 'Unknown',
        country: player.isOverseas ? 'Unknown' : 'India',
        retentionPriceInr: player.retentionAmountInr,
        isOverseas: player.isOverseas,
        retentionCategory: player.retentionCategory,
      })),
    };
  }
  return {
    configOrigin: 'VERIFIED_OFFICIAL',
    rules: {
      configOrigin: 'VERIFIED_OFFICIAL',
      maxSquadSize: 25,
      minSquadSize: null,
      maxOverseasInSquad: 8,
      maxOverseasInPlayingXI: 4,
      minBidIncrementsInr: null,
      minReservePerSlotInr: null,
    },
    franchiseSetups,
  };
}

/**
 * Resolves initial Mini Auction room state, with a verified-data-only local
 * development fallback when NEXT_PUBLIC_MINI_AUCTION_LOCAL_TEST=true.
 */
export function createInitialMiniAuctionStateForRoom(
  miniConfig?: MiniAuctionRoomConfigInput | null
): MiniAuctionRoomState {
  if (miniConfig) {
    const initRes = initializeMiniAuctionState(miniConfig);
    if (initRes.success && initRes.state) {
      return initRes.state;
    }
    return createPendingMiniAuctionState();
  }

  if (
    typeof process !== 'undefined' &&
    process.env &&
    process.env.NODE_ENV === 'development' &&
    process.env.NEXT_PUBLIC_MINI_AUCTION_LOCAL_TEST === 'true'
  ) {
    const initRes = initializeMiniAuctionState(createLocalDevMiniAuctionConfig());
    if (initRes.success && initRes.state) {
      return initRes.state;
    }
  }

  return createPendingMiniAuctionState();
}

export interface MiniConfigValidationResult {
  valid: boolean;
  missingFields: string[];
  errors: string[];
}

/**
 * Validates whether a Mini Auction configuration is complete and safe to initialize/start.
 * Rejects PENDING_OFFICIAL configurations and prevents TEST_ONLY fixtures from running in production.
 */
export function validateMiniAuctionConfiguration(
  config: MiniAuctionRoomConfigInput | MiniAuctionRoomState | null | undefined,
  activeFranchiseIds?: string[]
): MiniConfigValidationResult {
  const missingFields: string[] = [];
  const errors: string[] = [];

  if (!config) {
    return {
      valid: false,
      missingFields: [
        'mini_auction_config',
        'official_retention_lists',
        'official_franchise_purses',
        'official_squad_limits',
      ],
      errors: [
        'IPL 2027 Mini Auction official configuration is incomplete (retentions, franchise purses, and squad limits are pending verification).',
      ],
    };
  }

  if (config.configOrigin === 'PENDING_OFFICIAL') {
    missingFields.push(
      'official_retention_lists',
      'official_franchise_purses',
      'official_squad_limits'
    );
    errors.push(
      'IPL 2027 Mini Auction configuration is pending official verification. Retained players, remaining purses, and squad limits must be verified before starting.'
    );
  }

  if (process.env.NODE_ENV === 'production' && config.configOrigin === 'TEST_ONLY') {
    errors.push(
      'Test-only Mini Auction configuration cannot be used in production.'
    );
  }

  const rules = config.rules;
  if (!rules) {
    missingFields.push('rules');
    errors.push('Mini Auction rules configuration is missing.');
  } else {
    if (rules.maxSquadSize === null || !Number.isInteger(rules.maxSquadSize) || rules.maxSquadSize <= 0) {
      missingFields.push('rules.maxSquadSize');
      errors.push('Maximum squad size must be configured.');
    }
    if (
      rules.minSquadSize !== null &&
      (!Number.isInteger(rules.minSquadSize) ||
        rules.minSquadSize < 0 ||
        (rules.maxSquadSize !== null && rules.minSquadSize > rules.maxSquadSize))
    ) {
      errors.push('Minimum squad size is invalid relative to maxSquadSize.');
    }
    if (
      rules.maxOverseasInSquad === null ||
      !Number.isInteger(rules.maxOverseasInSquad) ||
      rules.maxOverseasInSquad < 0 ||
      (rules.maxSquadSize !== null && rules.maxOverseasInSquad > rules.maxSquadSize)
    ) {
      missingFields.push('rules.maxOverseasInSquad');
      errors.push('Maximum overseas players in squad must be configured.');
    }
    if (
      rules.maxOverseasInPlayingXI === null ||
      !Number.isInteger(rules.maxOverseasInPlayingXI) ||
      rules.maxOverseasInPlayingXI < 0
    ) {
      missingFields.push('rules.maxOverseasInPlayingXI');
      errors.push('Maximum overseas players in Playing XI must be configured.');
    }
  }

  const seenRetainedIds = new Set<string>();
  const seenRetainedNames = new Set<string>();

  const checkFranchiseIds =
    activeFranchiseIds && activeFranchiseIds.length > 0
      ? activeFranchiseIds
      : 'franchises' in config
        ? Object.keys(config.franchises)
        : Object.keys(config.franchiseSetups || {});

  if ('franchises' in config) {
    for (const fId of checkFranchiseIds) {
      const f = config.franchises[fId];
      if (!f) {
        errors.push(`Unknown Mini Auction franchise ID: ${fId}`);
        continue;
      }
      if (f.initialPurse === null || f.initialPurse < 0) {
        missingFields.push(`franchises.${fId}.initialPurse`);
        errors.push(`Initial purse missing or invalid for ${f.shortCode}.`);
      }
      if (f.remainingPurse === null || f.remainingPurse < 0) {
        missingFields.push(`franchises.${fId}.remainingPurse`);
        errors.push(`Remaining purse missing or invalid for ${f.shortCode}.`);
      }
      if (f.initialPurse !== null && f.remainingPurse !== null && f.remainingPurse > f.initialPurse) {
        errors.push(`Remaining purse exceeds initial purse for ${f.shortCode}.`);
      }
      for (const ret of f.retainedPlayers) {
        const nameKey = normalizePlayerNameKey(ret.player.name);
        if (seenRetainedIds.has(ret.player_id) || seenRetainedNames.has(nameKey)) {
          errors.push(`Duplicate retained player allocation detected: ${ret.player.name}`);
        }
        seenRetainedIds.add(ret.player_id);
        seenRetainedNames.add(nameKey);
      }
    }
  } else {
    const setups = config.franchiseSetups || {};
    for (const fId of checkFranchiseIds) {
      const setup = setups[fId];
      if (!setup) {
        missingFields.push(`franchiseSetups.${fId}`);
        errors.push(`Missing franchise purse/retention setup for ${fId.toUpperCase()}.`);
        continue;
      }
      if (setup.initialPurse === null || setup.initialPurse < 0) {
        missingFields.push(`franchiseSetups.${fId}.initialPurse`);
        errors.push(`Initial purse missing for ${fId.toUpperCase()}.`);
      }
      if (
        setup.initialPurse !== null &&
        setup.remainingPurse !== null &&
        setup.remainingPurse !== undefined &&
        setup.remainingPurse > setup.initialPurse
      ) {
        errors.push(`Remaining purse exceeds initial purse for ${fId.toUpperCase()}.`);
      }
      const retentionAdjustment = setup.retentionAdjustmentInr ?? 0;
      if (!Number.isSafeInteger(retentionAdjustment) || retentionAdjustment < 0) {
        errors.push(`Retention adjustment is invalid for ${fId.toUpperCase()}.`);
      }
      let computedRetentionSpend = 0;
      for (const ret of setup.retainedPlayers || []) {
        if (!Number.isSafeInteger(ret.retentionPriceInr) || ret.retentionPriceInr < 0) {
          errors.push(`Retention amount is invalid for ${ret.fullName}.`);
        } else {
          computedRetentionSpend += ret.retentionPriceInr;
        }
        const nameKey = normalizePlayerNameKey(ret.fullName);
        if (seenRetainedIds.has(ret.playerId) || seenRetainedNames.has(nameKey)) {
          errors.push(`Duplicate retained player allocation detected: ${ret.fullName}`);
        }
        seenRetainedIds.add(ret.playerId);
        seenRetainedNames.add(nameKey);
      }
      const expectedRetentionExpenditure = computedRetentionSpend + retentionAdjustment;
      if (
        config.configOrigin === 'VERIFIED_OFFICIAL' &&
        setup.retentionExpenditure !== null &&
        setup.retentionExpenditure !== expectedRetentionExpenditure
      ) {
        errors.push(`Retention expenditure does not reconcile for ${fId.toUpperCase()}.`);
      }
      const configuredRetentionExpenditure =
        setup.retentionExpenditure ?? expectedRetentionExpenditure;
      if (
        setup.initialPurse !== null &&
        (!Number.isSafeInteger(configuredRetentionExpenditure) ||
          configuredRetentionExpenditure < 0 ||
          configuredRetentionExpenditure > setup.initialPurse)
      ) {
        errors.push(`Retention expenditure is invalid for ${fId.toUpperCase()}.`);
      }
      if (
        setup.initialPurse !== null &&
        setup.remainingPurse !== null &&
        setup.remainingPurse !== undefined &&
        setup.remainingPurse !== setup.initialPurse - configuredRetentionExpenditure
      ) {
        errors.push(`Remaining purse does not reconcile for ${fId.toUpperCase()}.`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    missingFields,
    errors,
  };
}

function buildRetainedPlayerObject(
  input: MiniAuctionRetainedPlayerInput,
  franchiseName: string,
  franchiseCode: string
): Player {
  const overseas =
    input.isOverseas !== undefined
      ? input.isOverseas
      : isPlayerOverseas({ country: input.country });

  const basePrice = input.basePriceInr ?? input.retentionPriceInr ?? 0;

  return {
    id: input.playerId,
    name: input.fullName,
    player_name: input.fullName,
    role: input.role || 'Unknown',
    country: input.country,
    nationality: input.country,
    home_state: input.country,
    batting_style: '—',
    bowling_style: '—',
    base_price: basePrice,
    capped: true,
    tier: 'A',
    initials: input.fullName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(s => s[0].toUpperCase())
      .join(''),
    category: overseas ? 'International Star' : 'Marquee',
    image_url: '',
    team: franchiseName,
    team_code: franchiseCode,
    stats_2026: {
      season: '2026',
      source: 'Official Retained Roster',
      last_updated: '2026-12-03',
      verification_status: 'unavailable',
      matches: 0,
      innings: 0,
      runs: 0,
      highest_score: 0,
      batting_average: 0,
      strike_rate: 0,
      fifties: 0,
      hundreds: 0,
      fours: 0,
      sixes: 0,
      wickets: 0,
      economy_rate: 0,
      bowling_average: 0,
      best_bowling: '—',
      maidens: 0,
      dot_balls: 0,
      catches: 0,
      stumpings: 0,
      player_points: 700,
    },
    player_points: 700,
    has_verified_stats: false,
  };
}

/**
 * Safely initializes retained players, franchise purses, and slot counts from verified
 * (or test-only in non-prod) configuration. Never infers retentions from ipl2026Team.
 */
export function initializeMiniAuctionState(
  config: MiniAuctionRoomConfigInput
): {
  success: boolean;
  state?: MiniAuctionRoomState;
  errors?: string[];
} {
  const validation = validateMiniAuctionConfiguration(config);
  if (!validation.valid) {
    return { success: false, errors: validation.errors };
  }

  const state = createPendingMiniAuctionState();
  state.configOrigin = config.configOrigin;
  state.rules = { ...config.rules, configOrigin: config.configOrigin };

  const maxSquad = config.rules.maxSquadSize!;
  const maxOverseas = config.rules.maxOverseasInSquad!;
  const setups = config.franchiseSetups || {};
  const retainedIdSet = new Set<string>();

  for (const f of IPL_2027_MINI_FRANCHISES) {
    const setup: MiniAuctionFranchiseSetup | undefined = setups[f.franchiseId];
    const target = state.franchises[f.franchiseId];

    if (!setup) {
      // Franchise has no setup provided in this partial map -> keep explicit pending status
      continue;
    }

    const retainedEntries: BoughtPlayer[] = [];
    let indianCount = 0;
    let overseasCount = 0;
    let computedRetentionSpend = 0;

    for (const rInput of setup.retainedPlayers || []) {
      const playerObj = buildRetainedPlayerObject(rInput, f.name, f.shortCode);
      const overseas = rInput.isOverseas ?? isPlayerOverseas(playerObj);
      if (overseas) overseasCount++;
      else indianCount++;

      const retPrice = rInput.retentionPriceInr;
      computedRetentionSpend += retPrice;
      retainedIdSet.add(rInput.playerId);

      retainedEntries.push({
        player_id: rInput.playerId,
        player: playerObj,
        bought_for: 0, // Retained players must NOT be counted as auction purchases
        purchase_price: 0,
        timestamp: 0,
        is_retained: true,
        retention_price: retPrice,
        retention_category: rInput.retentionCategory || 'RETAINED',
        is_overseas: overseas,
      });
    }

    if (retainedEntries.length > maxSquad) {
      return {
        success: false,
        errors: [`${f.shortCode} retained players (${retainedEntries.length}) exceed maxSquadSize (${maxSquad}).`],
      };
    }

    if (overseasCount > maxOverseas) {
      return {
        success: false,
        errors: [`${f.shortCode} retained overseas players (${overseasCount}) exceed maxOverseasInSquad (${maxOverseas}).`],
      };
    }

    const retentionExpenditure =
      setup.retentionExpenditure !== null && setup.retentionExpenditure !== undefined
        ? setup.retentionExpenditure
        : computedRetentionSpend + (setup.retentionAdjustmentInr ?? 0);

    const remainingPurse =
      setup.initialPurse !== null
        ? setup.initialPurse - retentionExpenditure
        : null;

    const occupiedSlots = retainedEntries.length;
    const availableSlots = Math.max(0, maxSquad - occupiedSlots);
    const availableOverseas = Math.max(0, maxOverseas - overseasCount);

    target.retainedPlayers = retainedEntries;
    target.auctionPurchases = [];
    target.initialPurse = setup.initialPurse;
    target.retentionExpenditure = retentionExpenditure;
    target.retentionAdjustmentInr = setup.retentionAdjustmentInr ?? 0;
    target.remainingPurse = remainingPurse;
    target.auctionExpenditure = 0;
    target.totalExpenditure = retentionExpenditure;
    target.totalSquadSize = occupiedSlots;
    target.occupiedSquadSlots = occupiedSlots;
    target.availableSquadSlots = availableSlots;
    target.indianPlayerCount = indianCount;
    target.overseasPlayerCount = overseasCount;
    target.availableDomesticSlots = Math.max(0, maxSquad - maxOverseas - indianCount);
    target.availableOverseasSlots = availableOverseas;
    target.configStatus = config.configOrigin;
  }

  state.retainedPlayerIds = Array.from(retainedIdSet);
  if (process.env.NODE_ENV !== 'production' && config.configOrigin === 'TEST_ONLY' && config.allowTestPartialLobby) {
    state.allowTestPartialLobby = true;
  }
  return { success: true, state };
}

/**
 * Builds the Mini Auction player pool strictly from the 282-player official PDF dataset
 * (`IPL_2027_MINI_PLAYERS`), excluding any verified retained players and deduplicating IDs.
 */
export function buildMiniAuctionPool(
  miniState?: MiniAuctionRoomState | null,
  selectedIds?: readonly string[]
): Player[] {
  const excludedIds = new Set<string>(miniState?.retainedPlayerIds || []);
  const excludedNames = new Set<string>();

  if (miniState) {
    for (const f of Object.values(miniState.franchises)) {
      for (const r of f.retainedPlayers) {
        excludedIds.add(r.player_id);
        excludedNames.add(normalizePlayerNameKey(r.player.name));
      }
    }
  }

  const allowedIds =
    selectedIds && selectedIds.length > 0 ? new Set(selectedIds) : null;

  const seenIds = new Set<string>();
  const pool: Player[] = [];

  for (const raw of IPL_2027_MINI_PLAYERS) {
    if (seenIds.has(raw.id)) continue;
    if (excludedIds.has(raw.id)) continue;
    if (excludedNames.has(normalizePlayerNameKey(raw.fullName))) continue;
    if (allowedIds && !allowedIds.has(raw.id)) continue;

    seenIds.add(raw.id);
    pool.push(adaptMini2027RecordToPlayer(raw));
  }

  return pool;
}

let cachedMiniPlayerMap: Map<string, Player> | null = null;
let cachedMiniRawPlayerMap: Map<string, (typeof IPL_2027_MINI_PLAYERS)[number]> | null = null;

/**
 * Looks up the raw Phase 3 PDF record (`Ipl2027MiniPlayerRecord`) by player ID.
 */
export function getMini2027RawPlayerById(id: string) {
  if (!id) return undefined;
  if (!cachedMiniRawPlayerMap) {
    cachedMiniRawPlayerMap = new Map(IPL_2027_MINI_PLAYERS.map(raw => [raw.id, raw]));
  }
  return cachedMiniRawPlayerMap.get(id);
}

/**
 * Looks up a Mini Auction player by ID (`mini2027-001` .. `mini2027-282`) and adapts
 * it to the auction engine's `Player` interface without mutating `ALL_PLAYERS`.
 */
export function getMini2027PlayerById(id: string): Player | undefined {
  if (!id) return undefined;
  if (!cachedMiniPlayerMap) {
    cachedMiniPlayerMap = new Map(
      IPL_2027_MINI_PLAYERS.map(raw => [raw.id, adaptMini2027RecordToPlayer(raw)])
    );
  }
  return cachedMiniPlayerMap.get(id);
}

/**
 * Syncs a Participant's squad & purse fields from their MiniAuctionFranchiseState.
 */
export function syncParticipantWithMiniFranchise(
  participant: Participant,
  miniState: MiniAuctionRoomState
): void {
  const franchiseId = participant.franchise?.id?.toLowerCase();
  if (!franchiseId) return;

  const fState = miniState.franchises[franchiseId];
  if (!fState) return;

  participant.squad = [...fState.retainedPlayers, ...fState.auctionPurchases];
  if (fState.remainingPurse !== null) {
    participant.purse_remaining = fState.remainingPurse;
  }
  if (fState.initialPurse !== null) {
    participant.initial_purse = fState.initialPurse;
  }
  if (fState.retentionExpenditure !== null) {
    participant.retention_expenditure = fState.retentionExpenditure;
  }
  participant.auction_expenditure = fState.auctionExpenditure;
}

export interface MiniBidValidationResult {
  valid: boolean;
  reason?: string;
  expectedAmount?: number;
}

/**
 * Authoritative bid validator for IPL 2027 Mini Auction.
 * Validates phase, timer, official franchise membership, slot limits, overseas caps,
 * available purse, negative purse prevention, increment rules, and duplicate ownership.
 */
export function validateMiniAuctionBid(
  participant: Participant,
  auctionState: AuctionState,
  miniState: MiniAuctionRoomState | null | undefined,
  requestedIncrementOrAmount: number,
  isExplicitAmount: boolean = false
): MiniBidValidationResult {
  if (auctionState.phase === 'terminated' || auctionState.status === 'terminated') {
    return { valid: false, reason: 'AUCTION_TERMINATED: This auction has been terminated.' };
  }
  if (auctionState.phase === 'announcing') {
    return { valid: false, reason: 'Bidding has not started yet. Player announcement in progress.' };
  }
  if (auctionState.phase !== 'bidding') {
    return { valid: false, reason: 'Bidding is not currently active' };
  }
  if (auctionState.is_paused) {
    return { valid: false, reason: 'Auction is paused — awaiting host resume' };
  }
  if (auctionState.timer_ends_at <= Date.now()) {
    return { valid: false, reason: 'Time has expired for this player' };
  }

  const player = auctionState.current_player;
  if (!player) {
    return { valid: false, reason: 'No active player to bid on' };
  }

  if (!miniState || miniState.configOrigin === 'PENDING_OFFICIAL') {
    return {
      valid: false,
      reason: 'Mini Auction official configuration is incomplete (pending verified retentions, purses, and squad rules).',
    };
  }

  if (participant.is_spectator || participant.role === 'spectator') {
    return { valid: false, reason: 'Spectators cannot place bids.' };
  }

  if (
    participant.has_exited ||
    participant.participation_status === 'EXITED' ||
    participant.participation_status === 'DISQUALIFIED'
  ) {
    return { valid: false, reason: 'Inactive or exited participants cannot place bids.' };
  }

  const franchiseId = participant.franchise?.id?.toLowerCase();
  if (!franchiseId || franchiseId.startsWith('custom_') || !isValidMiniAuctionFranchise(franchiseId)) {
    return { valid: false, reason: 'You must hold one of the 10 official IPL franchises to bid.' };
  }

  const fState = miniState.franchises[franchiseId];
  if (!fState || fState.remainingPurse === null || fState.availableSquadSlots === null) {
    return {
      valid: false,
      reason: `Franchise ${participant.franchise?.short_code || franchiseId} has unverified purse or squad slot configuration.`,
    };
  }

  if (auctionState.current_bidder_id === participant.id) {
    return { valid: false, reason: 'You are already the highest bidder' };
  }

  if (
    participant.has_withdrawn_current ||
    auctionState.withdrawn_participant_ids.includes(participant.id)
  ) {
    return { valid: false, reason: 'You have withdrawn from this player' };
  }

  // Player availability & duplicate ownership checks
  if (miniState.retainedPlayerIds.includes(player.id)) {
    return { valid: false, reason: `${player.name} is a retained player and is not available in the auction.` };
  }
  if (miniState.soldPlayerIds.includes(player.id)) {
    return { valid: false, reason: `${player.name} has already been sold.` };
  }

  const playerNameKey = normalizePlayerNameKey(player.name);
  const ownedByAnyFranchise = Object.values(miniState.franchises).some(
    f =>
      f.retainedPlayers.some(r => r.player_id === player.id || normalizePlayerNameKey(r.player.name) === playerNameKey) ||
      f.auctionPurchases.some(b => b.player_id === player.id || normalizePlayerNameKey(b.player.name) === playerNameKey)
  );
  if (ownedByAnyFranchise) {
    return { valid: false, reason: `${player.name} is already owned by a franchise.` };
  }

  // Slot limit checks
  if (fState.availableSquadSlots <= 0) {
    return { valid: false, reason: 'Your franchise squad has reached its maximum slot limit.' };
  }

  // Overseas cap check
  const maxOverseas = miniState.rules.maxOverseasInSquad;
  if (isPlayerOverseas(player) && maxOverseas !== null) {
    if (fState.overseasPlayerCount >= maxOverseas) {
      return {
        valid: false,
        reason: `Overseas limit reached: ${fState.shortCode} already has ${fState.overseasPlayerCount}/${maxOverseas} overseas players.`,
      };
    }
  }

  // Target bid calculation & increment validation
  let targetBidAmount: number;
  if (isExplicitAmount) {
    targetBidAmount = requestedIncrementOrAmount;
  } else if (!auctionState.current_bidder_id || auctionState.current_bid === 0) {
    targetBidAmount = player.base_price;
  } else {
    targetBidAmount = auctionState.current_bid + requestedIncrementOrAmount;
  }

  if (!Number.isFinite(targetBidAmount) || targetBidAmount <= 0) {
    return { valid: false, reason: 'Invalid bid amount.' };
  }

  if (!auctionState.current_bidder_id || auctionState.current_bid === 0) {
    if (targetBidAmount < player.base_price) {
      return {
        valid: false,
        reason: `Opening bid must be at least base price of ${formatCurrency(player.base_price)}`,
        expectedAmount: targetBidAmount,
      };
    }
  } else {
    if (targetBidAmount <= auctionState.current_bid) {
      return {
        valid: false,
        reason: `Bid must be higher than current bid of ${formatCurrency(auctionState.current_bid)}`,
        expectedAmount: targetBidAmount,
      };
    }

    const increments = miniState.rules.minBidIncrementsInr;
    if (!isExplicitAmount && increments && increments.length > 0) {
      const minInc = Math.min(...increments);
      if (requestedIncrementOrAmount < minInc) {
        return {
          valid: false,
          reason: `Bid increment must be at least ${formatCurrency(minInc)}.`,
        };
      }
    }
  }

  // Purse validation & negative purse prevention
  if (targetBidAmount > fState.remainingPurse) {
    return {
      valid: false,
      reason: `Not enough purse: ${fState.shortCode} has ${formatCurrency(fState.remainingPurse)} remaining.`,
    };
  }

  const reservePerSlot = miniState.rules.minReservePerSlotInr;
  if (reservePerSlot !== null && reservePerSlot > 0) {
    const occupiedAfter = (fState.occupiedSquadSlots ?? 0) + 1;
    const minRequiredSquad = miniState.rules.minSquadSize ?? fState.totalSquadSize ?? occupiedAfter;
    const remainingRequiredSlotsAfter = Math.max(0, minRequiredSquad - occupiedAfter);
    const minReserveNeeded = remainingRequiredSlotsAfter * reservePerSlot;
    if (fState.remainingPurse - targetBidAmount < minReserveNeeded) {
      return {
        valid: false,
        reason: `Reserve rule: must retain ${formatCurrency(minReserveNeeded)} for remaining ${remainingRequiredSlotsAfter} required slot(s).`,
      };
    }
  }

  return { valid: true, expectedAmount: targetBidAmount };
}

export interface MiniSaleResult {
  success: boolean;
  reason?: string;
  franchiseState?: MiniAuctionFranchiseState;
  purchase?: BoughtPlayer;
}

/**
 * Atomically processes a player sale in an IPL 2027 Mini Auction room.
 * Updates franchise purse, auction expenditure, squad counts, Indian/overseas counters,
 * and marks the player sold while preventing duplicates and negative purses.
 */
export function processMiniAuctionSale(
  miniState: MiniAuctionRoomState,
  winner: Participant,
  player: Player,
  finalPrice: number,
  timestamp: number = Date.now()
): MiniSaleResult {
  if (miniState.configOrigin === 'PENDING_OFFICIAL') {
    return { success: false, reason: 'Mini Auction configuration is incomplete.' };
  }

  const franchiseId = winner.franchise?.id?.toLowerCase();
  if (!franchiseId || !isValidMiniAuctionFranchise(franchiseId)) {
    return { success: false, reason: 'Winner does not hold an official IPL franchise.' };
  }

  const fState = miniState.franchises[franchiseId];
  if (!fState || fState.remainingPurse === null || fState.availableSquadSlots === null) {
    return { success: false, reason: 'Winning franchise has incomplete purse or slot state.' };
  }

  if (!Number.isFinite(finalPrice) || finalPrice <= 0 || finalPrice < player.base_price) {
    return { success: false, reason: `Invalid sale price: ${finalPrice}` };
  }

  if (miniState.retainedPlayerIds.includes(player.id)) {
    return { success: false, reason: `Player ${player.name} is retained and cannot be sold.` };
  }

  if (miniState.soldPlayerIds.includes(player.id)) {
    return { success: false, reason: `Duplicate sale prevented for ${player.name}.` };
  }

  const playerNameKey = normalizePlayerNameKey(player.name);
  for (const f of Object.values(miniState.franchises)) {
    if (
      f.retainedPlayers.some(r => r.player_id === player.id || normalizePlayerNameKey(r.player.name) === playerNameKey) ||
      f.auctionPurchases.some(b => b.player_id === player.id || normalizePlayerNameKey(b.player.name) === playerNameKey)
    ) {
      return { success: false, reason: `Player ${player.name} is already allocated to ${f.shortCode}.` };
    }
  }

  if (fState.availableSquadSlots < 1) {
    return { success: false, reason: `${fState.shortCode} has reached maximum squad size.` };
  }

  if (finalPrice > fState.remainingPurse) {
    return { success: false, reason: `Insufficient purse for ${fState.shortCode}: cannot go negative.` };
  }

  const overseas = isPlayerOverseas(player);
  const maxOverseas = miniState.rules.maxOverseasInSquad;
  if (overseas && maxOverseas !== null && fState.overseasPlayerCount >= maxOverseas) {
    return { success: false, reason: `${fState.shortCode} overseas cap (${maxOverseas}) reached.` };
  }

  const purchase: BoughtPlayer = {
    player_id: player.id,
    player,
    bought_for: finalPrice,
    purchase_price: finalPrice,
    timestamp,
    is_retained: false,
  };

  // Atomic state mutation
  fState.remainingPurse = fState.remainingPurse - finalPrice;
  fState.auctionExpenditure = fState.auctionExpenditure + finalPrice;
  fState.totalExpenditure = (fState.retentionExpenditure ?? 0) + fState.auctionExpenditure;
  fState.auctionPurchases.push(purchase);
  fState.occupiedSquadSlots = (fState.occupiedSquadSlots ?? fState.retainedPlayers.length) + 1;
  fState.availableSquadSlots = Math.max(0, fState.availableSquadSlots - 1);

  if (overseas) {
    fState.overseasPlayerCount += 1;
  } else {
    fState.indianPlayerCount += 1;
  }

  fState.availableDomesticSlots = fState.availableSquadSlots;
  fState.availableOverseasSlots =
    maxOverseas !== null ? Math.max(0, maxOverseas - fState.overseasPlayerCount) : null;

  miniState.soldPlayerIds.push(player.id);
  miniState.unsoldPlayerIds = miniState.unsoldPlayerIds.filter(id => id !== player.id);

  syncParticipantWithMiniFranchise(winner, miniState);

  return { success: true, franchiseState: fState, purchase };
}

/**
 * Records a player as unsold in Mini Auction state without creating duplicate entries.
 */
export function processMiniAuctionUnsold(
  miniState: MiniAuctionRoomState,
  player: Player
): { success: boolean; reason?: string } {
  if (miniState.soldPlayerIds.includes(player.id) || miniState.retainedPlayerIds.includes(player.id)) {
    return { success: false, reason: `Player ${player.name} is already allocated and cannot be marked unsold.` };
  }

  if (!miniState.unsoldPlayerIds.includes(player.id)) {
    miniState.unsoldPlayerIds.push(player.id);
  }

  return { success: true };
}

/**
 * Restores a persisted MiniAuctionRoomState from a snapshot safely.
 */
export function restoreMiniAuctionState(
  rawState: MiniAuctionRoomState | null | undefined
): MiniAuctionRoomState {
  if (!rawState) {
    return createPendingMiniAuctionState();
  }

  const base = createPendingMiniAuctionState();
  base.configOrigin = rawState.configOrigin || 'PENDING_OFFICIAL';
  base.rules = {
    ...base.rules,
    ...(rawState.rules || {}),
    configOrigin: rawState.rules?.configOrigin || base.configOrigin,
  };
  base.retainedPlayerIds = Array.isArray(rawState.retainedPlayerIds)
    ? [...rawState.retainedPlayerIds]
    : [];
  base.soldPlayerIds = Array.isArray(rawState.soldPlayerIds)
    ? [...rawState.soldPlayerIds]
    : [];
  base.unsoldPlayerIds = Array.isArray(rawState.unsoldPlayerIds)
    ? [...rawState.unsoldPlayerIds]
    : [];
  if (
    process.env.NODE_ENV !== 'production' &&
    base.configOrigin === 'TEST_ONLY' &&
    rawState.allowTestPartialLobby
  ) {
    base.allowTestPartialLobby = true;
  }

  if (rawState.franchises) {
    for (const [fId, fData] of Object.entries(rawState.franchises)) {
      if (base.franchises[fId]) {
        base.franchises[fId] = {
          ...base.franchises[fId],
          ...fData,
          retainedPlayers: Array.isArray(fData.retainedPlayers) ? [...fData.retainedPlayers] : [],
          auctionPurchases: Array.isArray(fData.auctionPurchases) ? [...fData.auctionPurchases] : [],
        };
      }
    }
  }

  return base;
}

/**
 * Validates whether swapping `offeredPlayer` (leaving `sender`) for `requestedPlayer` (leaving `target`)
 * respects Mini Auction franchise validity and overseas cap constraints on both franchises.
 */
export function validateMiniAuctionTradeSwap(
  miniState: MiniAuctionRoomState,
  sender: Participant,
  target: Participant,
  offeredPlayer: Player,
  requestedPlayer: Player
): { valid: boolean; reason?: string } {
  const senderFId = sender.franchise?.id?.toLowerCase();
  const targetFId = target.franchise?.id?.toLowerCase();
  if (
    !senderFId ||
    !targetFId ||
    !isValidMiniAuctionFranchise(senderFId) ||
    !isValidMiniAuctionFranchise(targetFId)
  ) {
    return { valid: false, reason: 'Both participants must hold official IPL Mini Auction franchises.' };
  }

  const senderState = miniState.franchises[senderFId];
  const targetState = miniState.franchises[targetFId];
  if (!senderState || !targetState) {
    return { valid: false, reason: 'Franchise Mini Auction state is missing.' };
  }

  const maxOverseas = miniState.rules.maxOverseasInSquad;
  if (maxOverseas !== null) {
    const offeredOverseas = isPlayerOverseas(offeredPlayer);
    const requestedOverseas = isPlayerOverseas(requestedPlayer);

    const senderOverseasAfter =
      senderState.overseasPlayerCount - (offeredOverseas ? 1 : 0) + (requestedOverseas ? 1 : 0);
    const targetOverseasAfter =
      targetState.overseasPlayerCount - (requestedOverseas ? 1 : 0) + (offeredOverseas ? 1 : 0);

    if (senderOverseasAfter > maxOverseas) {
      return {
        valid: false,
        reason: `Trade violates ${senderState.shortCode} overseas limit (${senderOverseasAfter}/${maxOverseas}).`,
      };
    }
    if (targetOverseasAfter > maxOverseas) {
      return {
        valid: false,
        reason: `Trade violates ${targetState.shortCode} overseas limit (${targetOverseasAfter}/${maxOverseas}).`,
      };
    }
  }

  return { valid: true };
}

/**
 * Executes an atomic Mini Auction trade swap inside `miniState.franchises` and synchronizes
 * both participants' `squad` arrays and overseas/domestic slot counters.
 */
export function executeMiniAuctionTradeSwap(
  miniState: MiniAuctionRoomState,
  sender: Participant,
  target: Participant,
  offeredPlayer: Player,
  requestedPlayer: Player,
  timestamp: number = Date.now()
): { success: boolean; reason?: string } {
  const check = validateMiniAuctionTradeSwap(
    miniState,
    sender,
    target,
    offeredPlayer,
    requestedPlayer
  );
  if (!check.valid) {
    return { success: false, reason: check.reason };
  }

  const senderState = miniState.franchises[sender.franchise!.id.toLowerCase()];
  const targetState = miniState.franchises[target.franchise!.id.toLowerCase()];

  const extractMember = (
    fState: typeof senderState,
    playerId: string
  ): { item: BoughtPlayer; fromRetained: boolean } | null => {
    const pIdx = fState.auctionPurchases.findIndex((p) => p.player_id === playerId);
    if (pIdx !== -1) {
      const [item] = fState.auctionPurchases.splice(pIdx, 1);
      return { item, fromRetained: false };
    }
    const rIdx = fState.retainedPlayers.findIndex((p) => p.player_id === playerId);
    if (rIdx !== -1) {
      const [item] = fState.retainedPlayers.splice(rIdx, 1);
      return { item, fromRetained: true };
    }
    return null;
  };

  const fromSender = extractMember(senderState, offeredPlayer.id);
  const fromTarget = extractMember(targetState, requestedPlayer.id);

  if (fromSender && fromTarget) {
    const senderIncoming: BoughtPlayer = {
      ...fromTarget.item,
      player_id: requestedPlayer.id,
      player: requestedPlayer,
      bought_for: fromSender.item.bought_for,
      timestamp,
      is_retained: fromSender.fromRetained,
    };
    const targetIncoming: BoughtPlayer = {
      ...fromSender.item,
      player_id: offeredPlayer.id,
      player: offeredPlayer,
      bought_for: fromTarget.item.bought_for,
      timestamp,
      is_retained: fromTarget.fromRetained,
    };

    if (fromSender.fromRetained) {
      senderState.retainedPlayers.push(senderIncoming);
    } else {
      senderState.auctionPurchases.push(senderIncoming);
    }
    if (fromTarget.fromRetained) {
      targetState.retainedPlayers.push(targetIncoming);
    } else {
      targetState.auctionPurchases.push(targetIncoming);
    }
  }

  const recomputeCounts = (fState: typeof senderState) => {
    const allMembers = [...fState.retainedPlayers, ...fState.auctionPurchases];
    const overseas = allMembers.filter((m) => isPlayerOverseas(m.player)).length;
    const indian = allMembers.length - overseas;
    fState.overseasPlayerCount = overseas;
    fState.indianPlayerCount = indian;
    fState.occupiedSquadSlots = allMembers.length;
    const maxOverseas = miniState.rules.maxOverseasInSquad;
    fState.availableOverseasSlots =
      maxOverseas !== null ? Math.max(0, maxOverseas - overseas) : null;
  };

  recomputeCounts(senderState);
  recomputeCounts(targetState);

  syncParticipantWithMiniFranchise(sender, miniState);
  syncParticipantWithMiniFranchise(target, miniState);

  return { success: true };
}

