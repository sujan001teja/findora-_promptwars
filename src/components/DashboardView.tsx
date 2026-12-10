import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Clock,
  Cloud,
  Filter,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import {
  CurrentActor,
  DEFAULT_MATCHING_WEIGHTS,
  DashboardStats,
  EnrichedMatch,
  ITEM_CATEGORIES,
  ItemCategory,
  MatchingWeights,
  NotificationItem,
  PublicItemReport,
  RecoveryStatus,
  VerificationStatus,
} from '../types/findora';
import { ItemMedia } from './ItemMedia';
import { NotificationsPanel } from './NotificationsPanel';

interface DashboardViewProps {
  stats: DashboardStats;
  items: PublicItemReport[];
  matches: EnrichedMatch[];
  notifications: NotificationItem[];
  aiConfigured: boolean;
  userEmail?: string | null;
  currentActor?: CurrentActor | null;
  isLoading: boolean;
  onReportLost: () => void;
  onReportFound: () => void;
  onOpenMatch: (match: EnrichedMatch) => void;
  onRunSweep: (weights: MatchingWeights) => Promise<void>;
  onResetDemo: () => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
  onMarkItemRecovered: (id: string) => Promise<void>;
  onMarkNotificationRead: (id: string) => void;
  onSignInGoogle: () => Promise<void>;
  onSignOutGoogle: () => Promise<void>;
}

type DashboardTab = 'matches' | 'ledger' | 'notifications';

const RECOVERY_LABEL: Record<RecoveryStatus, string> = {
  match_detected: 'Match detected',
  owner_verification_pending: 'Owner verification pending',
  verification_completed: 'Verification completed',
  recovery_arranged: 'Recovery arranged',
  successfully_returned: 'Successfully returned',
};

const VERIFICATION_LABEL: Record<VerificationStatus, string> = {
  pending: 'Pending verification',
  passed: 'Verification passed',
  manual_review: 'Manual review',
};

export function DashboardView({
  stats,
  items,
  matches,
  notifications,
  aiConfigured,
  userEmail,
  currentActor,
  isLoading,
  onReportLost,
  onReportFound,
  onOpenMatch,
  onRunSweep,
  onResetDemo,
  onDeleteItem,
  onMarkItemRecovered,
  onMarkNotificationRead,
  onSignInGoogle,
  onSignOutGoogle,
}: DashboardViewProps) {
  const [activeTab, setActiveTab] = useState<DashboardTab>('matches');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | ItemCategory>('All');
  const [locationFilter, setLocationFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [reportTypeFilter, setReportTypeFilter] = useState<'all' | 'lost' | 'found'>('all');

  const [showWeights, setShowWeights] = useState(false);
  const [weights, setWeights] = useState<MatchingWeights>(DEFAULT_MATCHING_WEIGHTS);
  const [isSweeping, setIsSweeping] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);
  const [visibleLedgerCount, setVisibleLedgerCount] = useState(6);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const filteredMatches = useMemo(() => {
    return matches.filter((m) => {
      const lost = m.lostItem;
      const found = m.foundItem;
      if (categoryFilter !== 'All') {
        if (lost?.category !== categoryFilter && found?.category !== categoryFilter) {
          return false;
        }
      }
      if (locationFilter.trim()) {
        const needle = locationFilter.trim().toLowerCase();
        const combinedLoc = `${lost?.location || ''} ${found?.location || ''}`.toLowerCase();
        if (!combinedLoc.includes(needle)) return false;
      }
      if (dateFilter) {
        if (lost?.eventDate !== dateFilter && found?.eventDate !== dateFilter) {
          return false;
        }
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const haystack = [
          lost?.itemName,
          found?.itemName,
          lost?.description,
          found?.description,
          m.explanation,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [matches, categoryFilter, locationFilter, dateFilter, searchQuery]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (reportTypeFilter !== 'all' && item.reportType !== reportTypeFilter) {
        return false;
      }
      if (categoryFilter !== 'All' && item.category !== categoryFilter) {
        return false;
      }
      if (locationFilter.trim()) {
        if (!item.location.toLowerCase().includes(locationFilter.trim().toLowerCase())) {
          return false;
        }
      }
      if (dateFilter && item.eventDate !== dateFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const haystack = `${item.itemName} ${item.description} ${item.visibleCharacteristics}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [items, reportTypeFilter, categoryFilter, locationFilter, dateFilter, searchQuery]);

  const categoryBreakdown = useMemo(() => {
    const counts = ITEM_CATEGORIES.map((cat) => ({
      category: cat,
      count: items.filter((i) => i.category === cat).length,
    })).filter((c) => c.count > 0);
    const maxCount = Math.max(1, ...counts.map((c) => c.count));
    return { counts, maxCount };
  }, [items]);

  async function handleSweepClick() {
    setIsSweeping(true);
    try {
      await onRunSweep(weights);
    } finally {
      setIsSweeping(false);
    }
  }

  async function handleResetClick() {
    if (!confirmingReset) {
      setConfirmingReset(true);
      return;
    }
    setIsResetting(true);
    try {
      await onResetDemo();
      setConfirmingReset(false);
    } finally {
      setIsResetting(false);
    }
  }

  return (
    <section className="max-w-7xl mx-auto px-6 py-10 space-y-8 animate-fade-up">
      {/* Workspace Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-[#E5DFD2]">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#173D32] mb-1.5">
            Recovery Operations &amp; AI Match Review
          </p>
          <h1 className="font-serif-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#1E2421]">
            Matching &amp; Recovery Dashboard
          </h1>
          <p className="text-sm text-[#555E59] mt-1.5">
            {aiConfigured
              ? 'Connected to live Gemini Vision, Semantic Matching, and Verification Agents.'
              : 'Weighted baseline scoring active (configure GEMINI_API_KEY on server for live Gemini AI).'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {userEmail ? (
            <div className="inline-flex items-center gap-2 px-3 py-2 text-xs text-[#1E2421] bg-white border border-[#E5DFD2] rounded-lg">
              <Cloud className="w-3.5 h-3.5 text-[#173D32]" />
              <span className="max-w-[140px] truncate">{userEmail}</span>
              <button
                type="button"
                onClick={onSignOutGoogle}
                aria-label="Sign out of Google Cloud Sync"
                className="text-[#555E59] hover:text-[#173D32] cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onSignInGoogle}
              title="Sign In with Google (Cloud Sync)"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1E2421] bg-white hover:bg-[#F3EFE6] border border-[#E5DFD2] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Cloud className="w-3.5 h-3.5 text-[#173D32]" />
              Sign In with Google
            </button>
          )}

          {(items.length > 0 || matches.length > 0) &&
            (confirmingReset ? (
              <div className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-lg px-2 py-1">
                <button
                  type="button"
                  onClick={handleResetClick}
                  disabled={isResetting}
                  className="px-2.5 py-1 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded cursor-pointer"
                >
                  {isResetting ? 'Clearing...' : 'Confirm Clear'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingReset(false)}
                  className="px-2 py-1 text-xs text-[#555E59] hover:text-[#1E2421] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleResetClick}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#555E59] bg-white hover:bg-[#F3EFE6] border border-[#E5DFD2] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {currentActor?.isAdmin ? 'Clear Workspace' : 'Clear My Data'}
              </button>
            ))}

          <button
            type="button"
            onClick={onReportLost}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#173D32] hover:bg-[#102D24] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Report Lost
          </button>

          <button
            type="button"
            onClick={onReportFound}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#173D32] bg-[#DCE9DF] hover:bg-[#C3DAC9] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Report Found
          </button>
        </div>
      </div>

      {/* KPI Metrics & Value-Add Category Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 min-w-0 grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-white border border-[#E5DFD2] rounded-xl p-5 flex flex-col justify-between">
            <p className="text-xs font-medium text-[#555E59] mb-2">Total Lost Reports</p>
            <p className="font-serif-display text-4xl font-semibold tabular-nums text-[#1E2421]">
              {stats.totalLost}
            </p>
          </div>
          <div className="bg-white border border-[#E5DFD2] rounded-xl p-5 flex flex-col justify-between">
            <p className="text-xs font-medium text-[#555E59] mb-2">Total Found Reports</p>
            <p className="font-serif-display text-4xl font-semibold tabular-nums text-[#1E2421]">
              {stats.totalFound}
            </p>
          </div>
          <div className="bg-white border border-[#E5DFD2] rounded-xl p-5 flex flex-col justify-between">
            <p className="text-xs font-medium text-[#555E59] mb-2">Potential Matches</p>
            <p className="font-serif-display text-4xl font-semibold tabular-nums text-[#173D32]">
              {stats.potentialMatches}
            </p>
          </div>
          <div className="bg-[#ECF3EE] border border-[#DCE9DF] rounded-xl p-5 flex flex-col justify-between">
            <p className="text-xs font-medium text-[#173D32] mb-2">Successfully Recovered</p>
            <p className="font-serif-display text-4xl font-semibold tabular-nums text-[#173D32]">
              {stats.recoveredItems}
            </p>
          </div>
        </div>

        {/* Category Volume Mini-Chart */}
        <div className="lg:col-span-5 min-w-0 bg-white border border-[#E5DFD2] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#1E2421]">Active Reports by Category</span>
            <span className="font-mono tabular-nums text-[#555E59]">{items.length} total</span>
          </div>
          <div className="space-y-2">
            {categoryBreakdown.counts.length === 0 ? (
              <p className="text-xs text-[#555E59] py-4">
                No reports logged yet. Submitted items will appear grouped by category here.
              </p>
            ) : (
              categoryBreakdown.counts.map(({ category, count }) => (
                <div key={category} className="grid grid-cols-12 items-center gap-2 text-xs">
                  <span className="col-span-4 text-[#555E59] truncate">{category}</span>
                  <div className="col-span-6 h-2 bg-[#F3EFE6] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#173D32] rounded-full transition-all duration-300"
                      style={{ width: `${Math.round((count / categoryBreakdown.maxCount) * 100)}%` }}
                    />
                  </div>
                  <span className="col-span-2 text-right font-mono tabular-nums font-medium text-[#1E2421]">
                    {count}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Search, Filters & Configurable Weights */}
      <div className="bg-white border border-[#E5DFD2] rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="lg:col-span-2 relative">
            <Search className="w-4 h-4 text-[#555E59] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              aria-label="Search items or explanations"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search items, descriptions, or match rationale..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-[#FAF9F6] border border-[#E5DFD2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173D32] focus:bg-white"
            />
          </div>

          <div>
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'All' | ItemCategory)}
              className="w-full px-3 py-2 text-sm border border-[#E5DFD2] rounded-lg bg-[#FAF9F6] focus:outline-none focus:ring-2 focus:ring-[#173D32] focus:bg-white"
            >
              <option value="All">All Categories</option>
              {ITEM_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <input
              type="text"
              aria-label="Filter by location"
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              placeholder="Filter location (e.g., SFO, Seattle)"
              className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#E5DFD2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173D32] focus:bg-white"
            />
          </div>

          <div>
            <input
              type="date"
              aria-label="Filter by date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono bg-[#FAF9F6] border border-[#E5DFD2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173D32] focus:bg-white"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E5DFD2]">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setShowWeights((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E2421] hover:text-[#173D32] cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#173D32]" />
              {showWeights ? 'Hide Baseline Weights' : 'Configure Baseline Weights (40/30/20/10)'}
            </button>

            {(searchQuery || categoryFilter !== 'All' || locationFilter || dateFilter) && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCategoryFilter('All');
                  setLocationFilter('');
                  setDateFilter('');
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#173D32] hover:underline cursor-pointer"
              >
                <Filter className="w-3 h-3" />
                Clear filters
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleSweepClick}
            disabled={isSweeping}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#173D32] hover:bg-[#102D24] rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSweeping ? 'animate-spin' : ''}`} />
            {isSweeping ? 'Running Detective Sweep...' : 'Run AI Matching Sweep'}
          </button>
        </div>

        {showWeights && (
          <div className="pt-3 border-t border-[#E5DFD2] space-y-3 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {(() => {
                const total = Math.max(
                  0.01,
                  weights.visual + weights.description + weights.location + weights.date,
                );
                const pct = (val: number) => Math.round((val / total) * 100);
                return (
                  <>
                    <div>
                      <label htmlFor="weight-visual" className="block font-medium text-[#1E2421] mb-1">
                        Visual ({pct(weights.visual)}%)
                      </label>
                      <input
                        id="weight-visual"
                        type="range"
                        min={0.1}
                        max={0.7}
                        step={0.05}
                        value={weights.visual}
                        onChange={(e) =>
                          setWeights((w) => ({ ...w, visual: Number(e.target.value) }))
                        }
                        className="w-full accent-[#173D32]"
                      />
                    </div>
                    <div>
                      <label htmlFor="weight-desc" className="block font-medium text-[#1E2421] mb-1">
                        Description ({pct(weights.description)}%)
                      </label>
                      <input
                        id="weight-desc"
                        type="range"
                        min={0.1}
                        max={0.6}
                        step={0.05}
                        value={weights.description}
                        onChange={(e) =>
                          setWeights((w) => ({ ...w, description: Number(e.target.value) }))
                        }
                        className="w-full accent-[#173D32]"
                      />
                    </div>
                    <div>
                      <label htmlFor="weight-loc" className="block font-medium text-[#1E2421] mb-1">
                        Location ({pct(weights.location)}%)
                      </label>
                      <input
                        id="weight-loc"
                        type="range"
                        min={0.05}
                        max={0.5}
                        step={0.05}
                        value={weights.location}
                        onChange={(e) =>
                          setWeights((w) => ({ ...w, location: Number(e.target.value) }))
                        }
                        className="w-full accent-[#173D32]"
                      />
                    </div>
                    <div>
                      <label htmlFor="weight-date" className="block font-medium text-[#1E2421] mb-1">
                        Date ({pct(weights.date)}%)
                      </label>
                      <input
                        id="weight-date"
                        type="range"
                        min={0.05}
                        max={0.4}
                        step={0.05}
                        value={weights.date}
                        onChange={(e) =>
                          setWeights((w) => ({ ...w, date: Number(e.target.value) }))
                        }
                        className="w-full accent-[#173D32]"
                      />
                    </div>
                  </>
                );
              })()}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setWeights(DEFAULT_MATCHING_WEIGHTS)}
                className="text-xs font-medium text-[#173D32] hover:underline cursor-pointer"
              >
                Reset to 40 / 30 / 20 / 10
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Workspace Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5DFD2] pb-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F3EFE6] border border-[#E5DFD2] rounded-lg max-w-full">
          <button
            type="button"
            onClick={() => setActiveTab('matches')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'matches'
                ? 'bg-white text-[#173D32] shadow-sm'
                : 'text-[#555E59] hover:text-[#1E2421]'
            }`}
          >
            Matches ({filteredMatches.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ledger')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'ledger'
                ? 'bg-white text-[#173D32] shadow-sm'
                : 'text-[#555E59] hover:text-[#1E2421]'
            }`}
          >
            All Reports ({filteredItems.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('notifications')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'notifications'
                ? 'bg-white text-[#173D32] shadow-sm'
                : 'text-[#555E59] hover:text-[#1E2421]'
            }`}
          >
            Notifications ({unreadCount} unread)
          </button>
        </div>

        {activeTab === 'ledger' && (
          <div className="flex items-center gap-1 p-1 bg-[#F3EFE6] border border-[#E5DFD2] rounded-lg">
            {(['all', 'lost', 'found'] as const).map((typeOpt) => (
              <button
                key={typeOpt}
                type="button"
                onClick={() => setReportTypeFilter(typeOpt)}
                className={`px-3 py-1 text-xs font-medium rounded-md capitalize cursor-pointer ${
                  reportTypeFilter === typeOpt
                    ? 'bg-white text-[#173D32] shadow-sm'
                    : 'text-[#555E59]'
                }`}
              >
                {typeOpt}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Tab Content */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[1, 2].map((n) => (
            <div key={n} className="bg-white border border-[#E5DFD2] rounded-xl p-6 h-72 animate-pulse" />
          ))}
        </div>
      ) : activeTab === 'matches' ? (
        filteredMatches.length === 0 ? (
          <div className="bg-white border border-[#E5DFD2] rounded-xl p-12 text-center">
            <p className="font-serif-display text-2xl font-semibold text-[#1E2421]">
              {matches.length === 0 ? 'No matches detected yet' : 'No matches match your current filters'}
            </p>
            <p className="text-sm text-[#555E59] mt-1 mb-5">
              {matches.length === 0
                ? 'Log at least one lost item and one found item, then run an AI Matching Sweep.'
                : 'Clear active filters or run a fresh AI Matching Sweep after logging new items.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              {matches.length === 0 ? (
                <>
                  <button
                    type="button"
                    onClick={onReportLost}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#173D32] hover:bg-[#102D24] rounded-lg cursor-pointer"
                  >
                    Report Lost Item
                  </button>
                  <button
                    type="button"
                    onClick={onReportFound}
                    className="px-4 py-2 text-xs font-semibold text-[#173D32] bg-[#DCE9DF] hover:bg-[#C3DAC9] rounded-lg cursor-pointer"
                  >
                    Report Found Item
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleSweepClick}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#173D32] hover:bg-[#102D24] rounded-lg cursor-pointer"
                >
                  Run AI Matching Sweep
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {filteredMatches.map((match) => {
              const sharedFeatures = (match.lostItem?.aiVision?.visibleFeatures || []).slice(0, 3);
              return (
                <article
                  key={match.id}
                  className="bg-white border border-[#E5DFD2] rounded-xl p-6 lg:p-7 space-y-6 hover:border-[#173D32]/35 transition-colors"
                >
                  {/* Unboxed Header Line */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#555E59]">
                      <span className="font-semibold text-[#173D32]">
                        {match.lostItem?.category || 'Item'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {match.lostItem?.eventDate || match.createdAt.slice(0, 10)}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 text-xs">
                      <span className="text-[#555E59]">
                        {match.analysisSource === 'gemini_ai'
                          ? 'Gemini AI Matching'
                          : 'Weighted Heuristic'}
                      </span>
                    </div>
                  </div>

                  {/* Visual Side-by-Side Comparison with Connecting Bridge */}
                  <div className="grid grid-cols-1 md:grid-cols-11 gap-4 items-center">
                    {/* Lost Photograph */}
                    <div className="md:col-span-5 min-w-0 group">
                      <ItemMedia
                        imageUrl={match.lostItem?.imageUrl}
                        itemName={match.lostItem?.itemName || 'Lost item'}
                        category={match.lostItem?.category || 'Accessories'}
                        hoverZoom
                        className="w-full h-48 sm:h-52 rounded-lg mb-3"
                      />
                      <p className="text-xs font-medium text-[#8A5A2B]">Lost Report</p>
                      <h3 className="font-serif-display text-xl font-semibold text-[#1E2421] line-clamp-1">
                        {match.lostItem?.itemName || match.lostItemId}
                      </h3>
                      <p className="text-xs text-[#555E59] line-clamp-1 mt-0.5">
                        {match.lostItem?.location}
                      </p>
                    </div>

                    {/* Central Connecting Visual Bridge */}
                    <div className="md:col-span-1 min-w-0 flex md:flex-col items-center justify-center gap-2 py-2">
                      <div className="hidden md:block w-px h-8 bg-[#E5DFD2]" />
                      <div className="px-3 py-2.5 rounded-xl bg-[#ECF3EE] border border-[#DCE9DF] text-center shrink-0">
                        <ArrowLeftRight className="w-4 h-4 text-[#173D32] mx-auto mb-0.5" />
                        <span className="block text-xl font-bold font-mono tabular-nums text-[#173D32] leading-tight">
                          {match.confidenceScore}%
                        </span>
                        <span className="block text-[10px] text-[#555E59]">Confidence</span>
                      </div>
                      <div className="hidden md:block w-px h-8 bg-[#E5DFD2]" />
                    </div>

                    {/* Found Photograph */}
                    <div className="md:col-span-5 min-w-0 group">
                      <ItemMedia
                        imageUrl={match.foundItem?.imageUrl}
                        itemName={match.foundItem?.itemName || 'Found item'}
                        category={match.foundItem?.category || 'Accessories'}
                        hoverZoom
                        className="w-full h-48 sm:h-52 rounded-lg mb-3"
                      />
                      <p className="text-xs font-medium text-[#173D32]">Found Report</p>
                      <h3 className="font-serif-display text-xl font-semibold text-[#1E2421] line-clamp-1">
                        {match.foundItem?.itemName || match.foundItemId}
                      </h3>
                      <p className="text-xs text-[#555E59] line-clamp-1 mt-0.5">
                        {match.foundItem?.location}
                      </p>
                    </div>
                  </div>

                  {/* AI Rationale & Matching Characteristics */}
                  <div className="bg-[#FAF9F6] border border-[#E5DFD2] rounded-lg p-4 space-y-2.5">
                    <p className="text-sm text-[#1E2421] leading-relaxed">
                      {match.explanation}
                    </p>
                    {sharedFeatures.length > 0 && (
                      <p className="text-xs text-[#555E59]">
                        <strong className="text-[#173D32] font-medium">Observed traits:</strong>{' '}
                        {sharedFeatures.join(' · ')}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums text-[#555E59] pt-1">
                      <span>Visual {match.scoreBreakdown.visualScore}%</span>
                      <span aria-hidden="true">·</span>
                      <span>Desc {match.scoreBreakdown.descriptionScore}%</span>
                      <span aria-hidden="true">·</span>
                      <span>Location {match.scoreBreakdown.locationScore}%</span>
                      <span aria-hidden="true">·</span>
                      <span>Date {match.scoreBreakdown.dateScore}%</span>
                    </div>
                  </div>

                  {/* Statuses & Action */}
                  <div className="pt-2 border-t border-[#E5DFD2] flex flex-wrap items-center justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-5 text-xs">
                      <div className="flex items-center gap-1.5 font-medium text-[#1E2421]">
                        {match.verificationStatus === 'passed' ? (
                          <CheckCircle2 className="w-4 h-4 text-[#173D32]" />
                        ) : match.verificationStatus === 'manual_review' ? (
                          <AlertTriangle className="w-4 h-4 text-amber-700" />
                        ) : (
                          <Clock className="w-4 h-4 text-[#173D32]" />
                        )}
                        <span>{VERIFICATION_LABEL[match.verificationStatus]}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[#555E59]">
                        <ShieldCheck className="w-4 h-4 text-[#173D32]" />
                        <span>Recovery: {RECOVERY_LABEL[match.recoveryStatus]}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenMatch(match)}
                      className="px-5 py-2.5 text-xs font-semibold text-white bg-[#173D32] hover:bg-[#102D24] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {match.recoveryStatus === 'successfully_returned'
                        ? 'View Recovery Record'
                        : 'Verify Ownership'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : activeTab === 'ledger' ? (
        filteredItems.length === 0 ? (
          <div className="bg-white border border-[#E5DFD2] rounded-xl p-12 text-center">
            <p className="font-serif-display text-2xl font-semibold text-[#1E2421]">
              No items found
            </p>
            <p className="text-sm text-[#555E59] mt-1">
              Try adjusting your search or category filter, or submit a new item report.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredItems.slice(0, visibleLedgerCount).map((item) => {
                const canManage = Boolean(
                  currentActor?.isAdmin || (currentActor?.uid && item.ownerId === currentActor.uid),
                );
                const confirmingDelete = confirmingDeleteId === item.id;
                return (
                  <article
                    key={item.id}
                    className="group bg-white border border-[#E5DFD2] rounded-xl overflow-hidden flex flex-col hover:border-[#173D32]/35 transition-colors"
                  >
                    <ItemMedia
                      imageUrl={item.imageUrl}
                      itemName={item.itemName}
                      category={item.category}
                      hoverZoom
                      className="w-full aspect-[4/3]"
                    />
                    <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 text-xs text-[#555E59] mb-1.5">
                          <span
                            className={`font-semibold ${
                              item.reportType === 'lost' ? 'text-[#8A5A2B]' : 'text-[#173D32]'
                            }`}
                          >
                            {item.reportType === 'lost' ? 'Lost' : 'Found'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{item.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{item.eventDate}</span>
                        </div>
                        <h3 className="font-serif-display text-xl font-semibold text-[#1E2421] mb-1">
                          {item.itemName}
                        </h3>
                        <p className="text-xs text-[#555E59] mb-2">{item.location}</p>
                        <p className="text-sm text-[#555E59] line-clamp-2 leading-relaxed">
                          {item.description}
                        </p>
                        {item.aiVisionSummary && (
                          <p className="text-xs text-[#173D32] mt-2.5 pt-2.5 border-t border-[#E5DFD2]">
                            Vision summary: {item.aiVisionSummary}
                          </p>
                        )}
                      </div>

                      <div className="pt-3 border-t border-[#E5DFD2] space-y-2.5">
                        <div className="flex items-center justify-between text-xs text-[#555E59]">
                          <span>
                            Status: <strong className="text-[#1E2421] capitalize">{item.status}</strong>
                          </span>
                          <span className="font-mono">{item.contactMasked}</span>
                        </div>

                        {canManage && (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E5DFD2]/70">
                            {item.status !== 'recovered' ? (
                              <button
                                type="button"
                                onClick={() => onMarkItemRecovered(item.id)}
                                className="text-xs font-medium text-[#173D32] hover:underline cursor-pointer"
                              >
                                Mark Returned
                              </button>
                            ) : (
                              <span className="text-xs text-[#555E59]">Closed</span>
                            )}

                            {confirmingDelete ? (
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onDeleteItem(item.id);
                                    setConfirmingDeleteId(null);
                                  }}
                                  className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                                >
                                  Confirm Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmingDeleteId(null)}
                                  className="text-xs text-[#555E59] hover:underline cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmingDeleteId(item.id)}
                                className="inline-flex items-center gap-1 text-xs text-red-700 hover:underline cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Delete
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {filteredItems.length > visibleLedgerCount && (
              <div className="text-center pt-2">
                <button
                  type="button"
                  onClick={() => setVisibleLedgerCount((c) => c + 6)}
                  className="px-5 py-2.5 text-xs font-semibold text-[#173D32] bg-[#DCE9DF]/60 hover:bg-[#DCE9DF] rounded-lg transition-colors cursor-pointer"
                >
                  Show More Reports ({filteredItems.length - visibleLedgerCount} remaining)
                </button>
              </div>
            )}
          </div>
        )
      ) : (
        <NotificationsPanel
          notifications={notifications}
          onMarkRead={onMarkNotificationRead}
          onOpenMatch={(matchId) => {
            const target = matches.find((m) => m.id === matchId);
            if (target) onOpenMatch(target);
          }}
        />
      )}
    </section>
  );
}
