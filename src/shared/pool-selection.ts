import { Player } from './types';

export type PoolSortOption = 'name' | 'team' | 'role' | 'nationality' | 'price';

export interface PoolFilterOptions {
  searchTerm: string;
  roleFilter: string;
  nationalityFilter: string;
  teamFilter: string;
  tierFilter: string;
  sortBy: PoolSortOption;
  isPkl: boolean;
}

/**
 * Normalizes initial selection against valid player IDs in the database pool,
 * ensuring zero duplicates and no stale IDs.
 */
export function buildInitialPoolSelection(
  selectedIds: readonly string[],
  basePool: readonly Player[]
): Set<string> {
  const validIds = new Set(basePool.map(p => p.id));
  if (!selectedIds || selectedIds.length === 0) {
    return new Set(validIds);
  }
  const filtered = selectedIds.filter(id => validIds.has(id));
  return new Set(filtered);
}

/**
 * Selects all eligible players across the entire database pool.
 */
export function selectAllDatabasePlayers(basePool: readonly Player[]): Set<string> {
  return new Set(basePool.map(p => p.id));
}

/**
 * Clears all selections across the entire database pool.
 */
export function deselectAllPoolPlayers(): Set<string> {
  return new Set();
}

/**
 * Selects all currently filtered/visible players while preserving existing selections.
 */
export function selectFilteredPoolPlayers(
  currentSelection: ReadonlySet<string>,
  filteredPlayers: readonly Player[]
): Set<string> {
  const next = new Set(currentSelection);
  for (const p of filteredPlayers) {
    next.add(p.id);
  }
  return next;
}

/**
 * Deselects all currently filtered/visible players while preserving other selections.
 */
export function deselectFilteredPoolPlayers(
  currentSelection: ReadonlySet<string>,
  filteredPlayers: readonly Player[]
): Set<string> {
  const next = new Set(currentSelection);
  for (const p of filteredPlayers) {
    next.delete(p.id);
  }
  return next;
}

/**
 * Toggles an individual player ID in the selection set.
 */
export function togglePoolPlayer(
  currentSelection: ReadonlySet<string>,
  playerId: string
): Set<string> {
  const next = new Set(currentSelection);
  if (next.has(playerId)) {
    next.delete(playerId);
  } else {
    next.add(playerId);
  }
  return next;
}

/**
 * Filters and sorts players in the pool picker modal.
 */
export function filterAndSortPoolPlayers(
  basePool: readonly Player[],
  options: PoolFilterOptions
): Player[] {
  const { searchTerm, roleFilter, nationalityFilter, teamFilter, tierFilter, sortBy, isPkl } = options;
  const term = searchTerm.toLowerCase().trim();

  const filtered = basePool.filter(p => {
    if (term) {
      const matchesName = p.name.toLowerCase().includes(term);
      const matchesTeam = p.team ? p.team.toLowerCase().includes(term) : false;
      const matchesCode = p.team_code ? p.team_code.toLowerCase().includes(term) : false;
      const matchesNat =
        p.country.toLowerCase().includes(term) ||
        (p.nationality ? p.nationality.toLowerCase().includes(term) : false);

      if (!matchesName && !matchesTeam && !matchesCode && !matchesNat) {
        return false;
      }
    }

    if (roleFilter !== 'ALL') {
      const pRoleNorm = (p.role || '').toLowerCase().replace(/[^a-z]/g, '');
      const targetNorm = roleFilter.toLowerCase().replace(/[^a-z]/g, '');
      if (!pRoleNorm.includes(targetNorm) && !targetNorm.includes(pRoleNorm)) {
        if (targetNorm.startsWith('bat') && p.role !== 'BAT') return false;
        if (targetNorm.startsWith('bowl') && p.role !== 'BOWL') return false;
        if (targetNorm.startsWith('all') && p.role !== 'AR') return false;
        if (targetNorm.startsWith('wick') && p.role !== 'WK') return false;
        if (targetNorm.startsWith('raid') && p.role !== 'RAID') return false;
        if (targetNorm.startsWith('def') && p.role !== 'DEF') return false;
      }
    }

    if (nationalityFilter === 'INDIAN' && p.country !== 'India') return false;
    if (nationalityFilter === 'OVERSEAS' && p.country === 'India') return false;

    if (teamFilter !== 'ALL') {
      const matchesTeam = p.team?.toLowerCase() === teamFilter.toLowerCase();
      const matchesCode = p.team_code?.toLowerCase() === teamFilter.toLowerCase();
      if (!matchesTeam && !matchesCode) return false;
    }

    if (tierFilter !== 'ALL') {
      if ((p.tier || '').toUpperCase() !== tierFilter.toUpperCase()) return false;
    }

    return true;
  });

  return filtered.sort((a, b) => {
    switch (sortBy) {
      case 'name':
        return a.name.localeCompare(b.name);
      case 'team':
        return (a.team || '').localeCompare(b.team || '') || a.name.localeCompare(b.name);
      case 'role': {
        const roleOrder: Record<string, number> = isPkl
          ? { Raider: 1, RAID: 1, Defender: 2, DEF: 2, 'All-Rounder': 3, AR: 3 }
          : {
              Batter: 1, BAT: 1,
              Wicketkeeper: 2, 'Wicket Keeper': 2, WK: 2,
              'All-Rounder': 3, 'All Rounder': 3, AR: 3,
              Bowler: 4, BOWL: 4,
            };
        const orderA = roleOrder[a.role] || 9;
        const orderB = roleOrder[b.role] || 9;
        if (orderA !== orderB) return orderA - orderB;
        return a.name.localeCompare(b.name);
      }
      case 'nationality': {
        if (a.country === 'India' && b.country !== 'India') return -1;
        if (a.country !== 'India' && b.country === 'India') return 1;
        return a.country.localeCompare(b.country) || a.name.localeCompare(b.name);
      }
      case 'price':
        return b.base_price - a.base_price || a.name.localeCompare(b.name);
      default:
        return 0;
    }
  });
}
