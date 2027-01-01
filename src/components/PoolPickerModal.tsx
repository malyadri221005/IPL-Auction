'use client';

import React, { useState, useMemo } from 'react';
import { SportType } from '@/shared/types';
import { ALL_PLAYERS } from '@/shared/player-data';
import { ALL_PKL_PLAYERS, PKL_FRANCHISES } from '@/shared/pkl-player-data';
import { formatCurrency } from '@/shared/constants';
import {
  PoolSortOption,
  buildInitialPoolSelection,
  selectAllDatabasePlayers,
  deselectAllPoolPlayers,
  selectFilteredPoolPlayers,
  deselectFilteredPoolPlayers,
  togglePoolPlayer,
  filterAndSortPoolPlayers,
} from '@/shared/pool-selection';
import { Search, X, Check, ArrowUpDown, Filter, RotateCcw, CheckSquare, Square } from 'lucide-react';
import { PlayerPortrait } from '@/components/PlayerPortrait';

interface PoolPickerModalProps {
  selectedIds: string[];
  onSave: (newSelectedIds: string[]) => void;
  onClose: () => void;
  sportType?: SportType;
}

const IPL_FRANCHISES = [
  { name: 'Chennai Super Kings', code: 'Chennai', short: 'CSK' },
  { name: 'Delhi Capitals', code: 'Delhi', short: 'DC' },
  { name: 'Gujarat Titans', code: 'Gujarat', short: 'GT' },
  { name: 'Kolkata Knight Riders', code: 'Kolkata', short: 'KKR' },
  { name: 'Lucknow Super Giants', code: 'Lucknow', short: 'LSG' },
  { name: 'Mumbai Indians', code: 'Mumbai', short: 'MI' },
  { name: 'Punjab Kings', code: 'Punjab', short: 'PBKS' },
  { name: 'Rajasthan Royals', code: 'Rajasthan', short: 'RR' },
  { name: 'Royal Challengers Bengaluru', code: 'Bengaluru', short: 'RCB' },
  { name: 'Sunrisers Hyderabad', code: 'Hyderabad', short: 'SRH' },
];

export const PoolPickerModal: React.FC<PoolPickerModalProps> = ({
  selectedIds,
  onSave,
  onClose,
  sportType = 'IPL',
}) => {
  const isPkl = sportType === 'PKL';
  const basePool = isPkl ? ALL_PKL_PLAYERS : ALL_PLAYERS;
  const franchises = isPkl
    ? PKL_FRANCHISES.map(f => ({ name: f.name, code: f.short_code, short: f.short_code }))
    : IPL_FRANCHISES;

  const [currentSelection, setCurrentSelection] = useState<Set<string>>(() =>
    buildInitialPoolSelection(selectedIds, basePool)
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [nationalityFilter, setNationalityFilter] = useState<string>('ALL');
  const [teamFilter, setTeamFilter] = useState<string>('ALL');
  const [tierFilter, setTierFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<PoolSortOption>('name');

  const getRoleBadgeStyle = (role: string) => {
    const r = (role || '').toUpperCase();
    if (isPkl) {
      if (r.startsWith('RAID')) return 'bg-orange-500/20 text-orange-300 border-orange-500/30';
      if (r.startsWith('DEF')) return 'bg-blue-500/20 text-blue-300 border-blue-500/30';
      if (r.startsWith('ALL') || r === 'AR') return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30';
      return 'bg-gray-500/20 text-gray-300 border-gray-500/30';
    }
    if (r.startsWith('BAT')) return 'bg-amber-500/20 text-amber-300 border-amber-500/30';
    if (r.startsWith('BOWL')) return 'bg-blue-500/20 text-blue-300 border-blue-500/30';
    if (r.startsWith('ALL') || r === 'AR') return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30';
    if (r.startsWith('WICKET') || r === 'WK') return 'bg-purple-500/20 text-purple-300 border-purple-500/30';
    return 'bg-gray-500/20 text-gray-300 border-gray-500/30';
  };

  const filteredPlayers = useMemo(
    () =>
      filterAndSortPoolPlayers(basePool, {
        searchTerm,
        roleFilter,
        nationalityFilter,
        teamFilter,
        tierFilter,
        sortBy,
        isPkl,
      }),
    [basePool, isPkl, searchTerm, roleFilter, nationalityFilter, teamFilter, tierFilter, sortBy]
  );

  const hasActiveFilters = Boolean(
    searchTerm.trim() ||
      roleFilter !== 'ALL' ||
      nationalityFilter !== 'ALL' ||
      teamFilter !== 'ALL' ||
      tierFilter !== 'ALL'
  );

  const selectedFilteredCount = useMemo(
    () => filteredPlayers.filter(p => currentSelection.has(p.id)).length,
    [filteredPlayers, currentSelection]
  );

  const togglePlayer = (id: string) => {
    setCurrentSelection(prev => togglePoolPlayer(prev, id));
  };

  const handleSelectAllDatabase = () => {
    setCurrentSelection(selectAllDatabasePlayers(basePool));
  };

  const handleDeselectAllDatabase = () => {
    setCurrentSelection(deselectAllPoolPlayers());
  };

  const handleSelectFiltered = () => {
    setCurrentSelection(prev => selectFilteredPoolPlayers(prev, filteredPlayers));
  };

  const handleDeselectFiltered = () => {
    setCurrentSelection(prev => deselectFilteredPoolPlayers(prev, filteredPlayers));
  };

  const applyPreset = (preset: 'INDIAN' | 'OVERSEAS' | 'STARS' | 'UNCAPPED' | 'TIER_B') => {
    let ids: string[] = [];
    if (preset === 'INDIAN') {
      ids = basePool.filter(p => p.country === 'India').map(p => p.id);
    } else if (preset === 'OVERSEAS') {
      ids = basePool.filter(p => p.country !== 'India').map(p => p.id);
    } else if (preset === 'STARS') {
      ids = basePool.filter(p => p.tier === 'A').map(p => p.id);
    } else if (preset === 'TIER_B') {
      ids = basePool.filter(p => p.tier === 'B').map(p => p.id);
    } else if (preset === 'UNCAPPED') {
      ids = basePool.filter(p => !p.capped).map(p => p.id);
    }
    setCurrentSelection(new Set(ids));
  };

  const resetFilters = () => {
    setSearchTerm('');
    setRoleFilter('ALL');
    setNationalityFilter('ALL');
    setTeamFilter('ALL');
    setTierFilter('ALL');
    setSortBy('name');
  };

  const handleSave = () => {
    if (currentSelection.size === 0) return;
    const validIds = new Set(basePool.map(p => p.id));
    const cleanSelected = Array.from(currentSelection).filter(id => validIds.has(id));
    onSave(cleanSelected);
    onClose();
  };

  const tierOptions = isPkl
    ? [
        { label: 'All Tiers', value: 'ALL' },
        { label: 'Tier A', value: 'A' },
        { label: 'Tier B', value: 'B' },
        { label: 'Tier C', value: 'C' },
        { label: 'Tier D', value: 'D' },
      ]
    : [
        { label: 'All Tiers', value: 'ALL' },
        { label: 'Tier A', value: 'A' },
        { label: 'Tier B', value: 'B' },
        { label: 'Tier C', value: 'C' },
      ];

  const allDatabaseSelected = currentSelection.size === basePool.length;
  const noneSelected = currentSelection.size === 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6 bg-black/80 backdrop-blur-md">
      <div className="relative w-full max-w-5xl bg-night rounded-card border border-night-border shadow-2xl flex flex-col h-[92vh] overflow-hidden">
        {/* Header */}
        <div className="p-3.5 sm:p-5 border-b border-night-border flex items-start sm:items-center justify-between gap-3 bg-night-raised">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-xl font-bold text-floodlight">
                {isPkl ? 'Select PKL Player Pool' : 'Select Auction Player Pool'}
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-flare/10 text-flare text-[11px] font-bold border border-flare/20 whitespace-nowrap">
                Total Players: {basePool.length}
              </span>
            </div>
            <p className="text-xs text-floodlight-muted mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>
                Selected Players: <strong className="text-flare font-black tabular-nums">{currentSelection.size}</strong> / {basePool.length}
              </span>
              {hasActiveFilters && (
                <span className="text-floodlight-subtle">
                  · Matching Filters: <strong className="text-floodlight">{filteredPlayers.length}</strong> ({selectedFilteredCount} selected)
                </span>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-floodlight-muted hover:text-white hover:bg-night shrink-0"
            title="Close"
            aria-label="Close player selection"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Bulk Selection Bar — Clear Distinction Between Full Database & Filtered View */}
        <div className="px-3 sm:px-4 py-2.5 border-b border-night-border bg-[#302C30] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-floodlight-subtle">
              Full Database:
            </span>
            <button
              type="button"
              onClick={handleSelectAllDatabase}
              disabled={allDatabaseSelected}
              className="px-3 py-1.5 rounded-lg font-bold bg-flare/15 hover:bg-flare/25 border border-flare/40 text-flare disabled:opacity-45 disabled:cursor-not-allowed flex items-center gap-1.5 transition-colors"
            >
              <CheckSquare className="w-3.5 h-3.5" />
              <span>Select All ({basePool.length})</span>
            </button>
            <button
              type="button"
              onClick={handleDeselectAllDatabase}
              disabled={noneSelected}
              className="px-3 py-1.5 rounded-lg font-bold bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-300 disabled:opacity-45 disabled:cursor-not-allowed flex items-center gap-1.5 transition-colors"
            >
              <Square className="w-3.5 h-3.5" />
              <span>Deselect All</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-floodlight-subtle">
              Filtered View ({filteredPlayers.length}):
            </span>
            <button
              type="button"
              onClick={handleSelectFiltered}
              disabled={filteredPlayers.length === 0}
              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-night border border-night-border hover:border-flare/50 text-floodlight-muted hover:text-white disabled:opacity-40 transition-colors"
            >
              + Select Filtered ({filteredPlayers.length})
            </button>
            <button
              type="button"
              onClick={handleDeselectFiltered}
              disabled={filteredPlayers.length === 0 || selectedFilteredCount === 0}
              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-night border border-night-border hover:border-red-400/50 text-floodlight-muted hover:text-white disabled:opacity-40 transition-colors"
            >
              - Deselect Filtered ({selectedFilteredCount})
            </button>
          </div>
        </div>

        {/* Filter Controls & Presets */}
        <div className="p-3 sm:p-4 border-b border-night-border bg-night-raised/50 space-y-2.5">
          {/* Search bar & Sorting */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-floodlight-subtle" />
              <input
                type="text"
                placeholder={isPkl ? 'Search player name, kabaddi team, or country...' : 'Search player name, franchise, or nationality...'}
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full bg-night pl-9 pr-8 py-2 text-xs sm:text-sm rounded-pill text-floodlight border border-night-border focus:border-flare focus:outline-none placeholder:text-floodlight-subtle"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-floodlight-subtle hover:text-white"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Sorting Dropdown & Reset */}
            <div className="flex items-center gap-2 shrink-0">
              <div className="flex items-center gap-1.5 bg-night border border-night-border rounded-pill px-3 py-1.5 text-xs text-floodlight flex-1 sm:flex-initial">
                <ArrowUpDown className="w-3.5 h-3.5 text-flare shrink-0" />
                <span className="text-[11px] text-floodlight-subtle font-semibold">Sort:</span>
                <select
                  value={sortBy}
                  onChange={e => setSortBy(e.target.value as PoolSortOption)}
                  className="bg-transparent text-floodlight font-semibold outline-none cursor-pointer text-xs min-w-0"
                >
                  <option value="name" className="bg-night text-white">Alphabetical (A-Z)</option>
                  <option value="team" className="bg-night text-white">By Franchise</option>
                  <option value="role" className="bg-night text-white">By Role</option>
                  <option value="nationality" className="bg-night text-white">By Nationality</option>
                  <option value="price" className="bg-night text-white">By Base Price</option>
                </select>
              </div>

              {(hasActiveFilters || sortBy !== 'name') && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-2.5 py-1.5 rounded-pill text-xs font-semibold bg-night border border-night-border hover:border-flare text-floodlight-muted hover:text-white flex items-center gap-1 shrink-0"
                  title="Reset all filters"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span className="hidden sm:inline">Reset</span>
                </button>
              )}
            </div>
          </div>

          {/* Quick Selection Presets */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 text-xs">
            <span className="text-[11px] font-bold text-floodlight-subtle mr-1 shrink-0">PRESETS:</span>
            <button
              type="button"
              onClick={() => applyPreset('INDIAN')}
              className="px-2.5 py-1 rounded-pill text-xs font-semibold bg-night border border-night-border hover:border-flare text-floodlight whitespace-nowrap"
            >
              Indian Only
            </button>
            <button
              type="button"
              onClick={() => applyPreset('OVERSEAS')}
              className="px-2.5 py-1 rounded-pill text-xs font-semibold bg-night border border-night-border hover:border-flare text-floodlight whitespace-nowrap"
            >
              Overseas Only
            </button>
            <button
              type="button"
              onClick={() => applyPreset('STARS')}
              className="px-2.5 py-1 rounded-pill text-xs font-semibold bg-night border border-night-border hover:border-flare text-floodlight whitespace-nowrap"
            >
              {isPkl ? 'Category A' : 'Stars (Tier A)'}
            </button>
            {isPkl ? (
              <button
                type="button"
                onClick={() => applyPreset('TIER_B')}
                className="px-2.5 py-1 rounded-pill text-xs font-semibold bg-night border border-night-border hover:border-flare text-floodlight whitespace-nowrap"
              >
                Category B
              </button>
            ) : (
              <button
                type="button"
                onClick={() => applyPreset('UNCAPPED')}
                className="px-2.5 py-1 rounded-pill text-xs font-semibold bg-night border border-night-border hover:border-flare text-floodlight whitespace-nowrap"
              >
                Uncapped Only
              </button>
            )}
          </div>

          {/* Filter Chips: Role, Nationality, Tier, Franchise */}
          <div className="space-y-2 pt-1 border-t border-night-border/40 text-xs">
            {/* Role & Nationality Filters */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-floodlight-subtle text-[11px] font-bold w-14 flex-shrink-0">ROLE:</span>
              {(isPkl
                ? [
                    { label: 'All Roles', value: 'ALL' },
                    { label: 'Raider', value: 'Raider' },
                    { label: 'Defender', value: 'Defender' },
                    { label: 'All-Rounder', value: 'All-Rounder' },
                  ]
                : [
                    { label: 'All Roles', value: 'ALL' },
                    { label: 'Batter', value: 'Batter' },
                    { label: 'Bowler', value: 'Bowler' },
                    { label: 'All-rounder', value: 'All-Rounder' },
                    { label: 'Wicketkeeper', value: 'Wicketkeeper' },
                  ]
              ).map(r => (
                <button
                  type="button"
                  key={r.value}
                  onClick={() => setRoleFilter(r.value)}
                  className={`px-2.5 py-0.5 rounded-pill font-bold transition-all ${
                    roleFilter === r.value
                      ? 'bg-flare text-white shadow-flare'
                      : 'bg-night text-floodlight-muted border border-night-border hover:text-floodlight'
                  }`}
                >
                  {r.label}
                </button>
              ))}

              <span className="text-floodlight-subtle text-[11px] font-bold sm:ml-2 mr-1">NATIONALITY:</span>
              {[
                { label: 'All', value: 'ALL' },
                { label: 'Indian', value: 'INDIAN' },
                { label: 'Overseas', value: 'OVERSEAS' },
              ].map(c => (
                <button
                  type="button"
                  key={c.value}
                  onClick={() => setNationalityFilter(c.value)}
                  className={`px-2.5 py-0.5 rounded-pill font-bold transition-all ${
                    nationalityFilter === c.value
                      ? 'bg-flare text-white shadow-flare'
                      : 'bg-night text-floodlight-muted border border-night-border hover:text-floodlight'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            {/* Tier Filter */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-floodlight-subtle text-[11px] font-bold w-14 flex-shrink-0">TIER:</span>
              {tierOptions.map(t => (
                <button
                  type="button"
                  key={t.value}
                  onClick={() => setTierFilter(t.value)}
                  className={`px-2.5 py-0.5 rounded-pill font-bold transition-all ${
                    tierFilter === t.value
                      ? 'bg-flare text-white shadow-flare'
                      : 'bg-night text-floodlight-muted border border-night-border hover:text-floodlight'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Franchise Filter Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <span className="text-floodlight-subtle text-[11px] font-bold w-14 flex-shrink-0">TEAM:</span>
              <button
                type="button"
                onClick={() => setTeamFilter('ALL')}
                className={`px-2 py-0.5 rounded-pill text-[11px] font-bold whitespace-nowrap transition-all ${
                  teamFilter === 'ALL'
                    ? 'bg-flare text-white shadow-flare'
                    : 'bg-night text-floodlight-muted border border-night-border hover:text-floodlight'
                }`}
              >
                All Teams
              </button>
              {franchises.map(f => (
                <button
                  type="button"
                  key={f.code}
                  onClick={() => setTeamFilter(f.code)}
                  className={`px-2 py-0.5 rounded-pill text-[11px] font-bold whitespace-nowrap transition-all ${
                    teamFilter === f.code || teamFilter === f.name
                      ? 'bg-flare text-white shadow-flare'
                      : 'bg-night text-floodlight-muted border border-night-border hover:text-floodlight'
                  }`}
                  title={f.name}
                >
                  {f.short}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Players Grid / List */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 content-start">
          {filteredPlayers.length === 0 ? (
            <div className="col-span-full flex flex-col items-center justify-center p-12 text-center text-floodlight-muted">
              <Filter className="w-10 h-10 mb-2 stroke-1 text-floodlight-subtle" />
              <div className="font-bold text-sm text-floodlight">No players match the current filters</div>
              <p className="text-xs text-floodlight-subtle mt-1">Try relaxing your search terms or filters</p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-3 px-3 py-1 bg-night border border-night-border rounded-pill text-xs font-semibold hover:border-flare text-flare"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            filteredPlayers.map(p => {
              const isSelected = currentSelection.has(p.id);
              return (
                <div
                  key={p.id}
                  onClick={() => togglePlayer(p.id)}
                  className={`p-2.5 rounded-card border cursor-pointer select-none flex items-center justify-between transition-all ${
                    isSelected
                      ? 'bg-night-raised border-flare/70 shadow-sm'
                      : 'bg-night/50 border-night-border/60 opacity-65 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div
                      className={`w-5 h-5 rounded flex items-center justify-center border text-xs font-bold transition-all flex-shrink-0 ${
                        isSelected
                          ? 'bg-flare border-flare text-white'
                          : 'border-night-border bg-night text-transparent'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </div>

                    <div className="w-9 shrink-0">
                      <PlayerPortrait player={p} aspectRatio="4/5" variant="compact" />
                    </div>

                    <div className="truncate min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="font-bold text-xs sm:text-sm text-floodlight truncate">
                          {p.name}
                        </span>
                        {p.jersey_number && (
                          <span className="text-[10px] font-bold text-floodlight-subtle px-1.5 py-0.2 rounded bg-night border border-night-border flex-shrink-0">
                            PLAYER #{p.jersey_number}
                          </span>
                        )}
                      </div>

                      <div className="text-[11px] text-floodlight-muted flex items-center gap-1 mt-0.5 flex-wrap">
                        <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold border ${getRoleBadgeStyle(p.role)}`}>
                          {p.role}
                        </span>
                        <span>·</span>
                        <span className="truncate">{p.country}</span>
                        {p.team_code && (
                          <>
                            <span>·</span>
                            <span className="text-flare font-medium truncate">{p.team_code}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-right flex-shrink-0 ml-2">
                    <div className="font-display font-bold text-xs sm:text-sm text-floodlight tabular-nums">
                      {formatCurrency(p.base_price)}
                    </div>
                    <div className="text-[10px] text-floodlight-subtle">
                      Tier {p.tier} {p.capped ? '· Capped' : '· Uncapped'}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="p-3 sm:p-4 border-t border-night-border bg-night-raised flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="text-xs text-floodlight-muted">
            Showing <span className="font-bold text-floodlight">{filteredPlayers.length}</span> of{' '}
            <span className="font-bold text-floodlight">{basePool.length}</span> total players |{' '}
            <span className="font-bold text-flare">{currentSelection.size}</span> selected
            {currentSelection.size === 0 && (
              <span className="text-red-400 font-semibold ml-2">Select at least 1 player</span>
            )}
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-pill text-xs font-bold text-floodlight-muted hover:text-white border border-night-border"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={currentSelection.size === 0}
              className="px-5 sm:px-6 py-2 rounded-pill text-xs font-bold bg-flare hover:bg-flare-hover disabled:opacity-40 disabled:cursor-not-allowed text-white shadow-flare"
            >
              Confirm Pool ({currentSelection.size})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
