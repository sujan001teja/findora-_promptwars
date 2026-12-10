import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  Briefcase,
  Eye,
  FileText,
  GitCompare,
  Glasses,
  Laptop,
  LayoutGrid,
  Lock,
  MapPin,
  Search,
  SearchCheck,
  ShieldCheck,
  UserCheck,
  Wallet,
  Watch,
} from 'lucide-react';
import {
  DashboardStats,
  EnrichedMatch,
  ITEM_CATEGORIES,
  ItemCategory,
  PublicItemReport,
} from '../types/findora';
import { BrandMark } from './BrandMark';
import { ItemMedia } from './ItemMedia';

interface LandingViewProps {
  stats: DashboardStats;
  items: PublicItemReport[];
  matches: EnrichedMatch[];
  onReportLost: () => void;
  onReportFound: () => void;
  onOpenDashboard: () => void;
  onOpenMatch: (match: EnrichedMatch) => void;
}

const CATEGORY_ICONS: Record<'All' | ItemCategory, typeof Laptop> = {
  All: LayoutGrid,
  Bags: Briefcase,
  Electronics: Laptop,
  Watches: Watch,
  Wallets: Wallet,
  Documents: FileText,
  Accessories: Glasses,
};

export function LandingView({
  stats,
  items,
  matches,
  onReportLost,
  onReportFound,
  onOpenDashboard,
  onOpenMatch,
}: LandingViewProps) {
  const [discoverQuery, setDiscoverQuery] = useState('');
  const [discoverType, setDiscoverType] = useState<'all' | 'lost' | 'found'>('all');
  const [discoverCategory, setDiscoverCategory] = useState<'All' | ItemCategory>('All');
  const [discoverLimit, setDiscoverLimit] = useState(6);

  const spotlightMatch = matches.find((m) => m.recoveryStatus !== 'successfully_returned') || matches[0];

  const discoverItems = useMemo(() => {
    return items.filter((item) => {
      if (discoverType !== 'all' && item.reportType !== discoverType) return false;
      if (discoverCategory !== 'All' && item.category !== discoverCategory) return false;
      if (discoverQuery.trim()) {
        const q = discoverQuery.trim().toLowerCase();
        const hay = `${item.itemName} ${item.location} ${item.category} ${item.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, discoverType, discoverCategory, discoverQuery]);

  function findMatchForItem(itemId: string): EnrichedMatch | undefined {
    return matches.find((m) => m.lostItemId === itemId || m.foundItemId === itemId);
  }

  return (
    <div className="bg-[#FAF9F6] text-[#1E2421] overflow-x-hidden">
      {/* Editorial Asymmetric Photographic Hero */}
      <section className="max-w-7xl mx-auto px-6 pt-10 pb-16 lg:pt-14 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-5 min-w-0 space-y-6 animate-fade-up">
            <p className="text-xs font-medium tracking-wide text-[#173D32]">
              FINDORA · Lost Today. Found Tomorrow.
            </p>

            <h1 className="font-serif-display text-5xl sm:text-6xl lg:text-[4rem] font-semibold tracking-tight leading-[1.03] text-[#1E2421] [text-wrap:balance]">
              Lost Something?
              <br />
              <span className="italic font-medium text-[#173D32]">Let&apos;s Bring It Home.</span>
            </h1>

            <p className="text-base sm:text-lg text-[#555E59] leading-relaxed max-w-md">
              A smarter way to reconnect people with the things they thought were gone.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onReportLost}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 sm:px-6 sm:py-3.5 text-sm font-semibold text-white bg-[#173D32] hover:bg-[#102D24] rounded-lg transition-all duration-200 hover:-translate-y-0.5 whitespace-nowrap cursor-pointer"
              >
                Report a Lost Item
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onReportFound}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 sm:px-6 sm:py-3.5 text-sm font-semibold text-[#1E2421] bg-white hover:bg-[#F3EFE6] border border-[#E5DFD2] rounded-lg transition-all duration-200 whitespace-nowrap cursor-pointer"
              >
                I Found Something
              </button>
            </div>

            <div className="pt-2 flex items-center justify-between gap-4 border-t border-[#E5DFD2]">
              <p className="text-xs text-[#555E59] leading-relaxed max-w-sm">
                No mandatory registration to browse or file a report. Contact info and private verification clues remain hidden from public listings.
              </p>

              <a
                href="#discover"
                className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-[#173D32] hover:text-[#102D24] whitespace-nowrap shrink-0"
              >
                <span>Discover</span>
                <ArrowDown className="w-3.5 h-3.5 animate-discovery-float" />
              </a>
            </div>
          </div>

          {/* Clean Architectural Recovery Overview (No Demo Images) */}
          <div className="lg:col-span-7 min-w-0 relative">
            <div className="bg-white border border-[#E5DFD2] rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
              <div className="flex items-start justify-between gap-4 border-b border-[#E5DFD2] pb-5">
                <div>
                  <p className="text-xs font-medium text-[#173D32] mb-1">
                    Private Recovery Architecture
                  </p>
                  <h2 className="font-serif-display text-2xl sm:text-3xl font-semibold text-[#1E2421] leading-tight">
                    AI-guided matching with human-led verification
                  </h2>
                </div>
                <BrandMark className="w-10 h-10 shrink-0" tone="forest" />
              </div>

              {/* Clean 2x2 Capability Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-[#FAF9F6] border border-[#E5DFD2] rounded-xl p-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#173D32]">
                    <Eye className="w-4 h-4 shrink-0" />
                    <span>01. Real Photo Extraction</span>
                  </div>
                  <p className="text-xs text-[#555E59] leading-relaxed">
                    Upload your actual item photo. Gemini Vision indexes color, material, and distinctive features automatically.
                  </p>
                </div>

                <div className="bg-[#FAF9F6] border border-[#E5DFD2] rounded-xl p-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#173D32]">
                    <GitCompare className="w-4 h-4 shrink-0" />
                    <span>02. Weighted Detective Sweep</span>
                  </div>
                  <p className="text-xs text-[#555E59] leading-relaxed">
                    Compares lost and found reports across visual traits, description, location, and event date.
                  </p>
                </div>

                <div className="bg-[#FAF9F6] border border-[#E5DFD2] rounded-xl p-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#173D32]">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>03. Undisclosed Clue Check</span>
                  </div>
                  <p className="text-xs text-[#555E59] leading-relaxed">
                    Personal contact info and private proof remain encrypted away from public directory views.
                  </p>
                </div>

                <div className="bg-[#ECF3EE] border border-[#C3DAC9] rounded-xl p-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#173D32]">
                    <UserCheck className="w-4 h-4 shrink-0" />
                    <span>04. Confirmed Handover</span>
                  </div>
                  <p className="text-xs text-[#555E59] leading-relaxed">
                    Direct contact coordination unlocks only after private ownership questions pass review.
                  </p>
                </div>
              </div>

              {spotlightMatch ? (
                <button
                  type="button"
                  onClick={() => onOpenMatch(spotlightMatch)}
                  className="w-full bg-[#173D32] hover:bg-[#102D24] text-white rounded-xl p-4 text-left transition-colors flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs text-[#DCE9DF] mb-0.5">
                      Active Match Ready · {spotlightMatch.confidenceScore}% Confidence
                    </p>
                    <p className="text-sm font-semibold truncate">
                      {spotlightMatch.lostItem?.itemName}
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 shrink-0 text-[#DCE9DF]" />
                </button>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-[#555E59]">
                  <span>Workspace ready — file a lost or found report to initiate matching.</span>
                  <button
                    type="button"
                    onClick={onOpenDashboard}
                    className="font-semibold text-[#173D32] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    Open Dashboard
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Mobile Animated Discovery Cue + Snapshot Strip */}
        <div className="mt-12 pt-8 border-t border-[#E5DFD2] flex flex-col md:flex-row md:items-end justify-between gap-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-10 flex-1">
            <div>
              <p className="text-xs text-[#555E59] mb-1">Lost Reports</p>
              <p className="font-serif-display text-4xl font-semibold tabular-nums text-[#1E2421]">
                {stats.totalLost}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#555E59] mb-1">Found Reports</p>
              <p className="font-serif-display text-4xl font-semibold tabular-nums text-[#1E2421]">
                {stats.totalFound}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#555E59] mb-1">Potential Matches</p>
              <p className="font-serif-display text-4xl font-semibold tabular-nums text-[#173D32]">
                {stats.potentialMatches}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#555E59] mb-1">Confirmed Returns</p>
              <p className="font-serif-display text-4xl font-semibold tabular-nums text-[#173D32]">
                {stats.recoveredItems}
              </p>
            </div>
          </div>

          <a
            href="#discover"
            className="inline-flex sm:hidden items-center gap-2 text-xs font-medium text-[#173D32]"
          >
            <span>Scroll to Discover Listings</span>
            <ArrowDown className="w-3.5 h-3.5 animate-discovery-float" />
          </a>

          <button
            type="button"
            onClick={onOpenDashboard}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#173D32] hover:text-[#102D24] underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open Matching Dashboard
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* Searchable Discover Experience */}
      <section id="discover" className="bg-white border-y border-[#E5DFD2]">
        <div className="max-w-7xl mx-auto px-6 py-16 lg:py-20 space-y-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div>
              <p className="text-xs font-medium text-[#173D32] mb-2">
                Discover · Public Recovery Directory
              </p>
              <h2 className="font-serif-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#1E2421] [text-wrap:balance]">
                Recently reported around the world
              </h2>
            </div>

            {/* Search & Lost/Found Filter Bar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full lg:w-auto">
              <div className="relative flex-1 min-w-0 sm:w-72">
                <Search className="w-4 h-4 text-[#555E59] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  aria-label="Search Discover by item name or location"
                  value={discoverQuery}
                  onChange={(e) => setDiscoverQuery(e.target.value)}
                  placeholder="Search item or location (e.g. SFO, Leica, Watch)"
                  className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#FAF9F6] border border-[#E5DFD2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173D32] focus:bg-white"
                />
              </div>

              <div className="inline-flex p-1 bg-[#F3EFE6] rounded-lg border border-[#E5DFD2] shrink-0">
                {(['all', 'lost', 'found'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setDiscoverType(t)}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-md capitalize transition-colors whitespace-nowrap cursor-pointer ${
                      discoverType === t
                        ? 'bg-white text-[#173D32] shadow-sm'
                        : 'text-[#555E59] hover:text-[#1E2421]'
                    }`}
                  >
                    {t === 'all' ? 'All Items' : t}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Interactive Category Filter Strip */}
          <div className="flex flex-wrap items-center gap-2 pb-2">
            {(['All', ...ITEM_CATEGORIES] as const).map((cat) => {
              const Icon = CATEGORY_ICONS[cat];
              const active = discoverCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setDiscoverCategory(cat)}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#173D32] text-white border-[#173D32]'
                      : 'bg-[#FAF9F6] text-[#1E2421] border-[#E5DFD2] hover:bg-[#DCE9DF]/50'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{cat}</span>
                </button>
              );
            })}
          </div>

          {/* Public Discovery Cards / Clean Fresh Empty State */}
          {discoverItems.length === 0 ? (
            <div className="bg-[#FAF9F6] border border-[#E5DFD2] rounded-xl p-10 sm:p-12 text-center space-y-4">
              {items.length === 0 ? (
                <>
                  <p className="font-serif-display text-2xl font-semibold text-[#1E2421]">
                    The public directory is ready for its first report
                  </p>
                  <p className="text-sm text-[#555E59] max-w-lg mx-auto">
                    Submit a lost or found item with your photograph or description. FINDORA extracts visual details with Gemini AI and searches opposite-side reports automatically.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={onReportLost}
                      className="px-5 py-2.5 text-xs font-semibold text-white bg-[#173D32] hover:bg-[#102D24] rounded-lg transition-colors cursor-pointer"
                    >
                      Report a Lost Item
                    </button>
                    <button
                      type="button"
                      onClick={onReportFound}
                      className="px-5 py-2.5 text-xs font-semibold text-[#1E2421] bg-white hover:bg-[#F3EFE6] border border-[#E5DFD2] rounded-lg transition-colors cursor-pointer"
                    >
                      I Found Something
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="font-serif-display text-2xl font-semibold text-[#1E2421]">
                    No matching items in Discover
                  </p>
                  <p className="text-sm text-[#555E59]">
                    Clear your search or category filters to view all active reports.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setDiscoverQuery('');
                      setDiscoverType('all');
                      setDiscoverCategory('All');
                    }}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#173D32] hover:bg-[#102D24] rounded-lg cursor-pointer"
                  >
                    Reset Discover Filters
                  </button>
                </>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
              {discoverItems.slice(0, discoverLimit).map((item) => {
                const linkedMatch = findMatchForItem(item.id);
                return (
                  <article
                    key={item.id}
                    className="group bg-white border border-[#E5DFD2] rounded-xl overflow-hidden flex flex-col transition-all duration-300 hover:border-[#173D32]/40 hover:shadow-md"
                  >
                    <ItemMedia
                      imageUrl={item.imageUrl}
                      itemName={item.itemName}
                      category={item.category}
                      hoverZoom
                      className="w-full aspect-[4/3]"
                    />

                    <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                      <div>
                        {/* Unboxed Metadata Line */}
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#555E59] mb-2">
                          <span
                            className={`font-semibold ${
                              item.reportType === 'lost' ? 'text-[#8A5A2B]' : 'text-[#173D32]'
                            }`}
                          >
                            {item.reportType === 'lost' ? 'Lost Item' : 'Found Item'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{item.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{item.eventDate}</span>
                        </div>

                        <h3 className="font-serif-display text-xl font-semibold text-[#1E2421] leading-snug mb-1.5">
                          {item.itemName}
                        </h3>

                        <p className="text-xs text-[#555E59] flex items-center gap-1.5 mb-2.5">
                          <MapPin className="w-3.5 h-3.5 text-[#173D32] shrink-0" />
                          <span className="truncate">{item.location}</span>
                        </p>

                        <p className="text-sm text-[#555E59] line-clamp-2 leading-relaxed">
                          {item.description}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-[#E5DFD2] flex items-center justify-between gap-3">
                        <span className="text-xs text-[#555E59] capitalize">
                          Status: <strong className="text-[#1E2421] font-medium">{item.status}</strong>
                        </span>

                        {linkedMatch ? (
                          <button
                            type="button"
                            onClick={() => onOpenMatch(linkedMatch)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#173D32] hover:text-[#102D24] underline underline-offset-4 cursor-pointer"
                          >
                            <span>Inspect {linkedMatch.confidenceScore}% Match</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={onOpenDashboard}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E2421] hover:text-[#173D32] cursor-pointer"
                          >
                            <span>View in Dashboard</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {discoverItems.length > discoverLimit && (
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setDiscoverLimit((c) => c + 6)}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#173D32] bg-[#DCE9DF]/60 hover:bg-[#DCE9DF] rounded-lg transition-colors cursor-pointer"
              >
                Show More Listings ({discoverItems.length - discoverLimit} more)
              </button>
              <button
                type="button"
                onClick={onOpenDashboard}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-[#1E2421] bg-white hover:bg-[#F3EFE6] border border-[#E5DFD2] rounded-lg transition-colors cursor-pointer"
              >
                Open Matching Dashboard
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </section>

      {/* How It Works & Four-Agent Intelligence */}
      <section id="how-it-works" className="max-w-7xl mx-auto px-6 py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-5 min-w-0 space-y-5">
            <p className="text-xs font-medium text-[#173D32]">How It Works</p>
            <h2 className="font-serif-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#1E2421] [text-wrap:balance]">
              Intelligent matching, verified by people—never guesswork.
            </h2>
            <p className="text-sm sm:text-base text-[#555E59] leading-relaxed">
              FINDORA coordinates four specialized AI agents with transparent baseline weights. High similarity scores guide discovery, while hidden details and human confirmation protect rightful owners.
            </p>

            {/* Transparent Baseline Weights Card */}
            <div className="bg-white border border-[#E5DFD2] rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#1E2421]">
                  Configurable Baseline Weights
                </h3>
                <span className="text-xs text-[#555E59]">Investigative Aid</span>
              </div>

              <div className="space-y-3.5 text-xs">
                <div>
                  <div className="flex justify-between mb-1.5">
                    <span className="text-[#1E2421] font-medium">Visual &amp; Material Attributes</span>
                    <span className="font-mono tabular-nums font-semibold text-[#173D32]">40%</span>
                  </div>
                  <div className="h-2 bg-[#F3EFE6] rounded-full overflow-hidden">
                    <div className="h-full bg-[#173D32] w-[40%]" />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between mb-1.5">
                    <span className="text-[#1E2421] font-medium">Description Alignment</span>
                    <span className="font-mono tabular-nums font-semibold text-[#173D32]">30%</span>
                  </div>
                  <div className="h-2 bg-[#F3EFE6] rounded-full overflow-hidden">
                    <div className="h-full bg-[#215043] w-[30%]" />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between mb-1.5">
                    <span className="text-[#1E2421] font-medium">Location Proximity</span>
                    <span className="font-mono tabular-nums font-semibold text-[#173D32]">20%</span>
                  </div>
                  <div className="h-2 bg-[#F3EFE6] rounded-full overflow-hidden">
                    <div className="h-full bg-[#688B7C] w-[20%]" />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between mb-1.5">
                    <span className="text-[#1E2421] font-medium">Date &amp; Timeline Consistency</span>
                    <span className="font-mono tabular-nums font-semibold text-[#173D32]">10%</span>
                  </div>
                  <div className="h-2 bg-[#F3EFE6] rounded-full overflow-hidden">
                    <div className="h-full bg-[#B9AE99] w-[10%]" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="bg-white border border-[#E5DFD2] rounded-xl p-6 space-y-3">
              <div className="w-10 h-10 rounded-lg bg-[#DCE9DF] flex items-center justify-center text-[#173D32]">
                <Eye className="w-5 h-5" />
              </div>
              <p className="text-xs font-mono text-[#555E59]">01 · Vision Agent</p>
              <h3 className="font-serif-display text-2xl font-semibold text-[#1E2421]">
                Visual Recognition
              </h3>
              <p className="text-sm text-[#555E59] leading-relaxed">
                Inspects uploaded photographs via Gemini Vision to extract color, silhouette, material, and recognizable hardware traits cleanly.
              </p>
            </div>

            <div className="bg-white border border-[#E5DFD2] rounded-xl p-6 space-y-3">
              <div className="w-10 h-10 rounded-lg bg-[#DCE9DF] flex items-center justify-center text-[#173D32]">
                <GitCompare className="w-5 h-5" />
              </div>
              <p className="text-xs font-mono text-[#555E59]">02 · Matching Agent</p>
              <h3 className="font-serif-display text-2xl font-semibold text-[#1E2421]">
                Weighted Comparison
              </h3>
              <p className="text-sm text-[#555E59] leading-relaxed">
                Compares opposite-side reports across photo attributes, text context, location, and date—explaining every candidate match clearly.
              </p>
            </div>

            <div className="bg-white border border-[#E5DFD2] rounded-xl p-6 space-y-3">
              <div className="w-10 h-10 rounded-lg bg-[#DCE9DF] flex items-center justify-center text-[#173D32]">
                <SearchCheck className="w-5 h-5" />
              </div>
              <p className="text-xs font-mono text-[#555E59]">03 · Verification Agent</p>
              <h3 className="font-serif-display text-2xl font-semibold text-[#1E2421]">
                Private Ownership Q&amp;A
              </h3>
              <p className="text-sm text-[#555E59] leading-relaxed">
                Asks claimants about undisclosed details never shown in public listings. Uncertain answers escalate directly to human review.
              </p>
            </div>

            <div className="bg-white border border-[#E5DFD2] rounded-xl p-6 space-y-3">
              <div className="w-10 h-10 rounded-lg bg-[#DCE9DF] flex items-center justify-center text-[#173D32]">
                <UserCheck className="w-5 h-5" />
              </div>
              <p className="text-xs font-mono text-[#555E59]">04 · Recovery Agent</p>
              <h3 className="font-serif-display text-2xl font-semibold text-[#1E2421]">
                Human-Confirmed Handover
              </h3>
              <p className="text-sm text-[#555E59] leading-relaxed">
                Coordinates safe return notifications and requires explicit human confirmation before marking any item successfully returned.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Trust & Privacy Architecture Strip */}
      <section id="trust-privacy" className="bg-[#DCE9DF]/45 border-y border-[#E5DFD2]">
        <div className="max-w-7xl mx-auto px-6 py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 min-w-0 space-y-5">
            <p className="text-xs font-medium text-[#173D32]">Trust &amp; Privacy Architecture</p>
            <h2 className="font-serif-display text-3xl sm:text-4xl font-semibold text-[#1E2421] [text-wrap:balance]">
              Built to safeguard personal contact details and private proof
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2">
              <div className="flex items-start gap-3">
                <Lock className="w-5 h-5 text-[#173D32] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-[#1E2421] mb-1">
                    Isolated PII &amp; Clues
                  </h3>
                  <p className="text-sm text-[#555E59] leading-relaxed">
                    Emails, phone numbers, and secret identifiers reside in private subcollections—never exposed publicly.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-[#173D32] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-[#1E2421] mb-1">
                    Human Gate Always Active
                  </h3>
                  <p className="text-sm text-[#555E59] leading-relaxed">
                    AI similarity never awards ownership automatically. Verification and physical handover remain human-led.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 min-w-0 bg-[#173D32] text-white rounded-xl p-6 sm:p-8 space-y-5">
            <h3 className="font-serif-display text-2xl sm:text-3xl font-semibold text-white">
              Experience the full recovery workspace
            </h3>
            <p className="text-sm text-[#DCE9DF] leading-relaxed">
              Review AI-detected matches side by side, answer private ownership verification questions, or log a new item with Gemini Vision.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onOpenDashboard}
                className="px-5 py-2.5 text-sm font-semibold text-[#173D32] bg-[#FAF9F6] hover:bg-[#EDE5D4] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Open Matching Dashboard
              </button>
              <button
                type="button"
                onClick={onReportLost}
                className="px-5 py-2.5 text-sm font-medium text-white border border-[#DCE9DF]/40 hover:bg-[#215043] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Report Lost Item
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Luxury Editorial Footer */}
      <footer className="bg-[#FAF9F6] border-t border-[#E5DFD2]">
        <div className="max-w-7xl mx-auto px-6 py-12 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <BrandMark className="w-7 h-7" tone="forest" />
            <div>
              <p className="font-serif-display text-lg font-semibold text-[#1E2421] leading-none">
                FINDORA
              </p>
              <p className="text-xs text-[#555E59] mt-1">
                Lost Today. Found Tomorrow. · Privacy-first Global Lost &amp; Found Discovery
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs text-[#555E59]">
            <a href="#discover" className="hover:text-[#173D32] transition-colors">
              Discover
            </a>
            <a href="#how-it-works" className="hover:text-[#173D32] transition-colors">
              How It Works
            </a>
            <a href="#trust-privacy" className="hover:text-[#173D32] transition-colors">
              Trust &amp; Privacy
            </a>
            <span aria-hidden="true">·</span>
            <span>Concierge: concierge@findora.example</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
