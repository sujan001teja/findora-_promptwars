import { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { Menu, X } from 'lucide-react';
import {
  CreateReportPayload,
  CurrentActor,
  DashboardStats,
  EnrichedMatch,
  MatchingWeights,
  NotificationItem,
  PublicItemReport,
  ReportType,
} from './types/findora';
import { apiFetch } from './lib/api';
import {
  fetchUserCloudItems,
  persistReportToFirestore,
  signInWithGoogle,
  signOutGoogle,
  subscribeToAuth,
  testFirestoreConnection,
  uploadItemImageIfAvailable,
} from './lib/firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BrandMark } from './components/BrandMark';
import { LandingView } from './components/LandingView';
import { DashboardView } from './components/DashboardView';
import { ReportFormView } from './components/ReportFormView';
import { VerificationModal } from './components/VerificationModal';
import { AssistantWidget } from './components/AssistantWidget';

type AppView = 'landing' | 'dashboard' | 'report';

function getInitialView(): AppView {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      return 'dashboard';
    }
  }
  return 'landing';
}

export default function App() {
  const [view, setView] = useState<AppView>(getInitialView);
  const [reportMode, setReportMode] = useState<ReportType>('lost');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [stats, setStats] = useState<DashboardStats>({
    totalLost: 0,
    totalFound: 0,
    potentialMatches: 0,
    recoveredItems: 0,
  });
  const [items, setItems] = useState<PublicItemReport[]>([]);
  const [matches, setMatches] = useState<EnrichedMatch[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [aiConfigured, setAiConfigured] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);

  const [selectedMatch, setSelectedMatch] = useState<EnrichedMatch | null>(null);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [currentActor, setCurrentActor] = useState<CurrentActor | null>(null);

  const fetchDashboardState = useCallback(async () => {
    setIsLoading(true);
    setApiError(null);
    try {
      const res = await apiFetch('/api/dashboard');
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load FINDORA dashboard.');
      }
      setCurrentActor(data.actor || null);
      setStats(data.stats);
      setItems(data.items || []);
      setMatches(data.matches || []);
      setNotifications(data.notifications || []);
      setAiConfigured(Boolean(data.aiConfigured));
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Unable to reach FINDORA server.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    testFirestoreConnection();
    const unsubscribe = subscribeToAuth((user) => {
      setCurrentUser(user);
      fetchDashboardState();
      if (user && user.emailVerified) {
        fetchUserCloudItems(user.uid)
          .then((cloudItems) => {
            if (cloudItems.length === 0) return;
            setItems((prev) => {
              const existingIds = new Set(prev.map((i) => i.id));
              const additions = cloudItems.filter((c) => !existingIds.has(c.id));
              return additions.length > 0 ? [...additions, ...prev] : prev;
            });
          })
          .catch(() => {
            // Non-fatal if Firestore list query is unavailable
          });
      }
    });
    fetchDashboardState();
    return unsubscribe;
  }, [fetchDashboardState]);

  function navigateToReport(mode: ReportType) {
    setReportMode(mode);
    setView('report');
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function navigateTo(nextView: AppView) {
    setView(nextView);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function navigateToLandingSection(sectionId: string) {
    setView('landing');
    setMobileNavOpen(false);
    requestAnimationFrame(() => {
      setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth' });
        }
      }, 40);
    });
  }

  async function handleRunSweep(weights: MatchingWeights) {
    setApiError(null);
    const res = await apiFetch('/api/matches/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ weights }),
    });
    const data = await res.json();
    if (res.ok) {
      setMatches(data.matches || []);
      setStats(data.stats || stats);
      setNotifications(data.notifications || notifications);
    } else {
      setApiError(data.error || 'Matching sweep failed.');
    }
  }

  async function handleResetDemo() {
    setApiError(null);
    const res = await apiFetch('/api/workspace/clear', { method: 'POST' });
    const data = await res.json();
    if (res.ok) {
      setStats(data.stats);
      setItems(data.items || []);
      setMatches(data.matches || []);
      setNotifications(data.notifications || []);
    } else {
      setApiError(data.error || 'Unable to clear workspace.');
    }
  }

  async function handleDeleteItem(id: string) {
    setApiError(null);
    const res = await apiFetch(`/api/items/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (res.ok) {
      setStats(data.stats);
      setItems(data.items || []);
      setMatches(data.matches || []);
      setNotifications(data.notifications || []);
    } else {
      setApiError(data.error || 'Unable to delete report.');
    }
  }

  async function handleMarkItemRecovered(id: string) {
    setApiError(null);
    const res = await apiFetch(`/api/items/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'recovered' }),
    });
    const data = await res.json();
    if (res.ok) {
      setItems((prev) => prev.map((it) => (it.id === id ? data.item : it)));
      setStats(data.stats || stats);
    } else {
      setApiError(data.error || 'Unable to update report status.');
    }
  }

  async function handleMarkNotificationRead(id: string) {
    const res = await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
    if (res.ok) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n)),
      );
    } else {
      setApiError('Unable to mark notification as read.');
    }
  }

  function handleMatchUpdated(updatedMatch: EnrichedMatch) {
    setMatches((prev) =>
      prev.map((m) => (m.id === updatedMatch.id ? updatedMatch : m)),
    );
    setSelectedMatch(updatedMatch);
    fetchDashboardState();
  }

  async function handleSaveToCloud(
    item: PublicItemReport,
    payload: CreateReportPayload,
  ): Promise<{ synced: boolean; imageNote?: string }> {
    if (!currentUser || !currentUser.emailVerified) {
      return { synced: false };
    }
    const uploadRes = await uploadItemImageIfAvailable(item.id, payload.imageDataUrl);
    await persistReportToFirestore(
      item,
      {
        ownerId: currentUser.uid,
        reporterName: payload.reporterName,
        contactInfo: payload.contactInfo,
        hiddenDetails: payload.hiddenDetails || '',
      },
      uploadRes.url,
    );
    return {
      synced: true,
      imageNote:
        payload.imageDataUrl && !uploadRes.storedInFirebaseStorage
          ? 'metadata saved; enable Firebase Storage bucket rules for cloud image files'
          : undefined,
    };
  }

  async function handleGoogleSignIn() {
    try {
      await signInWithGoogle();
    } catch (err) {
      setApiError(
        err instanceof Error ? err.message : 'Google sign-in was cancelled or unavailable.',
      );
    }
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-[#1E2421]">
        {/* Strict 3-Zone Top Bar Contract */}
        <header className="sticky top-0 z-40 bg-[#FAF9F6]/95 backdrop-blur-sm border-b border-[#E5DFD2]">
          <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
            {/* Zone 1: Custom Icon + Wordmark */}
            <button
              type="button"
              onClick={() => navigateTo('landing')}
              className="inline-flex items-center gap-2.5 font-serif-display text-2xl font-semibold tracking-tight text-[#1E2421] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BrandMark className="w-7 h-7 shrink-0" tone="forest" />
              <span>FINDORA</span>
            </button>

            {/* Zone 2: Concise Single-Line Navigation Links */}
            <nav
              aria-label="Primary navigation"
              className="hidden md:flex items-center gap-7 text-sm font-medium text-[#555E59]"
            >
              <button
                type="button"
                onClick={() => navigateToLandingSection('discover')}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  view === 'landing'
                    ? 'text-[#173D32] underline underline-offset-8 decoration-2 decoration-[#173D32]'
                    : 'hover:text-[#173D32]'
                }`}
              >
                Discover
              </button>
              <button
                type="button"
                onClick={() => navigateToLandingSection('how-it-works')}
                className="py-1 hover:text-[#173D32] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                How It Works
              </button>
              <button
                type="button"
                onClick={() => navigateToReport('lost')}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  view === 'report' && reportMode === 'lost'
                    ? 'text-[#173D32] underline underline-offset-8 decoration-2 decoration-[#173D32]'
                    : 'hover:text-[#173D32]'
                }`}
              >
                Report Lost
              </button>
              <button
                type="button"
                onClick={() => navigateToReport('found')}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  view === 'report' && reportMode === 'found'
                    ? 'text-[#173D32] underline underline-offset-8 decoration-2 decoration-[#173D32]'
                    : 'hover:text-[#173D32]'
                }`}
              >
                Report Found
              </button>
            </nav>

            {/* Zone 3: 1 Primary Action + Mobile Menu Toggle */}
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() =>
                  view === 'dashboard' ? navigateToReport('lost') : navigateTo('dashboard')
                }
                className="hidden sm:inline-flex items-center px-4 py-2 text-xs font-semibold text-white bg-[#173D32] hover:bg-[#102D24] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {view === 'dashboard'
                  ? 'New Report'
                  : currentUser
                    ? 'Explore Dashboard'
                    : 'Sign In / Explore'}
              </button>

              <button
                type="button"
                aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
                aria-expanded={mobileNavOpen}
                onClick={() => setMobileNavOpen((prev) => !prev)}
                className="md:hidden p-2 text-[#1E2421] hover:text-[#173D32] rounded-lg hover:bg-[#F3EFE6] cursor-pointer"
              >
                {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {mobileNavOpen && (
            <nav
              aria-label="Mobile navigation"
              className="md:hidden border-t border-[#E5DFD2] bg-white px-6 py-4 flex flex-col gap-3 text-sm font-medium"
            >
              <button
                type="button"
                onClick={() => navigateToLandingSection('discover')}
                className="text-left py-2 text-[#1E2421] hover:text-[#173D32]"
              >
                Discover
              </button>
              <button
                type="button"
                onClick={() => navigateToLandingSection('how-it-works')}
                className="text-left py-2 text-[#1E2421] hover:text-[#173D32]"
              >
                How It Works
              </button>
              <button
                type="button"
                onClick={() => navigateToReport('lost')}
                className="text-left py-2 text-[#1E2421] hover:text-[#173D32]"
              >
                Report Lost
              </button>
              <button
                type="button"
                onClick={() => navigateToReport('found')}
                className="text-left py-2 text-[#1E2421] hover:text-[#173D32]"
              >
                Report Found
              </button>
              <button
                type="button"
                onClick={() => navigateTo('dashboard')}
                className="text-left py-2 font-semibold text-[#173D32]"
              >
                Sign In / Explore Dashboard
              </button>
            </nav>
          )}
        </header>

        {apiError && (
          <div className="max-w-7xl mx-auto w-full px-6 pt-4">
            <div
              role="alert"
              className="bg-amber-50 border border-amber-200 text-amber-900 text-sm rounded-lg px-4 py-3 flex items-center justify-between gap-4"
            >
              <span>{apiError}</span>
              <button
                type="button"
                onClick={() => setApiError(null)}
                className="text-xs font-semibold underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <main className="flex-1">
          {view === 'landing' && (
            <LandingView
              stats={stats}
              items={items}
              matches={matches}
              onReportLost={() => navigateToReport('lost')}
              onReportFound={() => navigateToReport('found')}
              onOpenDashboard={() => navigateTo('dashboard')}
              onOpenMatch={(match) => setSelectedMatch(match)}
            />
          )}

          {view === 'dashboard' && (
            <DashboardView
              stats={stats}
              items={items}
              matches={matches}
              notifications={notifications}
              aiConfigured={aiConfigured}
              userEmail={currentUser?.email}
              currentActor={currentActor}
              isLoading={isLoading}
              onReportLost={() => navigateToReport('lost')}
              onReportFound={() => navigateToReport('found')}
              onOpenMatch={(match) => setSelectedMatch(match)}
              onRunSweep={handleRunSweep}
              onResetDemo={handleResetDemo}
              onDeleteItem={handleDeleteItem}
              onMarkItemRecovered={handleMarkItemRecovered}
              onMarkNotificationRead={handleMarkNotificationRead}
              onSignInGoogle={handleGoogleSignIn}
              onSignOutGoogle={signOutGoogle}
            />
          )}

          {view === 'report' && (
            <ReportFormView
              mode={reportMode}
              userId={currentUser?.uid}
              userEmail={currentUser?.email}
              userName={currentUser?.displayName}
              onModeChange={(nextMode) => setReportMode(nextMode)}
              onSubmitted={() => {
                fetchDashboardState();
              }}
              onNavigateDashboard={() => navigateTo('dashboard')}
              onSaveToCloud={currentUser ? handleSaveToCloud : undefined}
            />
          )}
        </main>

        <VerificationModal
          match={selectedMatch}
          currentActor={currentActor}
          onClose={() => setSelectedMatch(null)}
          onUpdated={handleMatchUpdated}
        />

        <AssistantWidget />
      </div>
    </ErrorBoundary>
  );
}
