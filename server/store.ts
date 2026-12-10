import fs from 'node:fs';
import path from 'node:path';
import { sanitizePublicItem } from '../src/lib/validation';
import {
  DashboardStats,
  EnrichedMatch,
  FullItemRecord,
  MatchRecord,
  NotificationItem,
  PublicItemReport,
  RecoveryCoordination,
} from '../src/types/findora';

const DATA_DIR = path.resolve(process.cwd(), '.findora-data');
const STORE_FILE = path.join(DATA_DIR, 'store.json');

interface PersistedState {
  items: FullItemRecord[];
  matches: MatchRecord[];
  notifications: NotificationItem[];
}

class FindoraStore {
  private items: FullItemRecord[] = [];
  private matches: MatchRecord[] = [];
  private notifications: NotificationItem[] = [];
  private epoch = 0;

  constructor() {
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    try {
      if (!fs.existsSync(STORE_FILE)) return;
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (Array.isArray(parsed.items)) {
        this.items = parsed.items.filter((i) => !i.isDemo);
      }
      if (Array.isArray(parsed.matches)) {
        this.matches = parsed.matches.filter((m) => !m.isDemo);
      }
      if (Array.isArray(parsed.notifications)) {
        this.notifications = parsed.notifications.filter((n) => !n.isDemo);
      }
    } catch {
      // Fall back safely to clean empty workspace if persisted JSON is unreadable
    }
  }

  private saveToDisk(): void {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = `${STORE_FILE}.tmp`;
      const payload: PersistedState = {
        items: this.items,
        matches: this.matches,
        notifications: this.notifications,
      };
      fs.writeFileSync(tmp, JSON.stringify(payload), 'utf8');
      fs.renameSync(tmp, STORE_FILE);
    } catch {
      // Ignore write failures in read-only test/sandbox environments
    }
  }

  getEpoch(): number {
    return this.epoch;
  }

  clearWorkspace(): void {
    this.epoch += 1;
    this.items = [];
    this.matches = [];
    this.notifications = [];
    this.saveToDisk();
  }

  clearWorkspaceForActor(uid: string, isAdmin: boolean): void {
    if (isAdmin) {
      this.clearWorkspace();
      return;
    }
    this.epoch += 1;
    const removedItemIds = new Set(
      this.items.filter((i) => i.ownerId === uid).map((i) => i.id),
    );
    this.items = this.items.filter((i) => i.ownerId !== uid);
    this.matches = this.matches.filter(
      (m) => !removedItemIds.has(m.lostItemId) && !removedItemIds.has(m.foundItemId),
    );
    this.notifications = this.notifications.filter((n) => n.userId !== uid);
    this.saveToDisk();
  }

  resetDemoData(): void {
    this.clearWorkspace();
  }

  getAllFullItems(): FullItemRecord[] {
    return this.items;
  }

  getPublicItems(): PublicItemReport[] {
    return this.items
      .map((item) => sanitizePublicItem(item))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }

  getFullItemById(id: string): FullItemRecord | undefined {
    return this.items.find((item) => item.id === id);
  }

  getPublicItemById(id: string): PublicItemReport | undefined {
    const found = this.getFullItemById(id);
    return found ? sanitizePublicItem(found) : undefined;
  }

  addItem(record: FullItemRecord): void {
    this.items.unshift(record);
    this.saveToDisk();
  }

  updateItemStatus(id: string, status: FullItemRecord['status']): void {
    const item = this.items.find((i) => i.id === id);
    if (item) {
      item.status = status;
      item.updatedAt = new Date().toISOString();
      this.saveToDisk();
    }
  }

  updateItemFields(
    id: string,
    updates: Partial<Pick<FullItemRecord, 'itemName' | 'description' | 'visibleCharacteristics' | 'location' | 'status'>>,
  ): FullItemRecord | undefined {
    const item = this.items.find((i) => i.id === id);
    if (!item) return undefined;
    if (typeof updates.itemName === 'string') item.itemName = updates.itemName.trim();
    if (typeof updates.description === 'string') item.description = updates.description.trim();
    if (typeof updates.visibleCharacteristics === 'string') {
      item.visibleCharacteristics = updates.visibleCharacteristics.trim();
    }
    if (typeof updates.location === 'string') item.location = updates.location.trim();
    if (updates.status) item.status = updates.status;
    item.updatedAt = new Date().toISOString();
    this.saveToDisk();
    return item;
  }

  deleteItem(id: string): boolean {
    const exists = this.items.some((i) => i.id === id);
    if (!exists) return false;
    this.items = this.items.filter((i) => i.id !== id);
    const removedMatchIds = new Set(
      this.matches
        .filter((m) => m.lostItemId === id || m.foundItemId === id)
        .map((m) => m.id),
    );
    this.matches = this.matches.filter(
      (m) => m.lostItemId !== id && m.foundItemId !== id,
    );
    this.notifications = this.notifications.filter(
      (n) => !n.matchId || !removedMatchIds.has(n.matchId),
    );
    this.saveToDisk();
    return true;
  }

  getMatches(): MatchRecord[] {
    return [...this.matches].sort((a, b) => b.confidenceScore - a.confidenceScore);
  }

  enrichMatch(m: MatchRecord): EnrichedMatch {
    const lostFull = this.getFullItemById(m.lostItemId);
    const foundFull = this.getFullItemById(m.foundItemId);
    const unlocked = m.verificationStatus === 'passed';

    let recoveryCoordination: RecoveryCoordination | undefined;
    if (unlocked && lostFull && foundFull) {
      recoveryCoordination = {
        ownerName: lostFull.privateDetails.reporterName,
        ownerContact: lostFull.privateDetails.contactInfo,
        finderName: foundFull.privateDetails.reporterName,
        finderContact: foundFull.privateDetails.contactInfo,
      };
    }

    return {
      ...m,
      lostItem: lostFull ? sanitizePublicItem(lostFull) : undefined,
      foundItem: foundFull ? sanitizePublicItem(foundFull) : undefined,
      recoveryCoordination,
    };
  }

  getEnrichedMatches(): EnrichedMatch[] {
    return this.getMatches().map((m) => this.enrichMatch(m));
  }

  getEnrichedMatchesForActor(uid: string, isAdmin: boolean): EnrichedMatch[] {
    return this.getMatches().map((m) => {
      const enriched = this.enrichMatch(m);
      const canSeeContacts = isAdmin || m.lostOwnerId === uid || m.foundOwnerId === uid;
      if (!canSeeContacts) {
        const { recoveryCoordination: _stripped, ...rest } = enriched;
        return rest;
      }
      return enriched;
    });
  }

  getMatchById(id: string): MatchRecord | undefined {
    return this.matches.find((m) => m.id === id);
  }

  findMatchByPair(lostItemId: string, foundItemId: string): MatchRecord | undefined {
    return this.matches.find(
      (m) => m.lostItemId === lostItemId && m.foundItemId === foundItemId,
    );
  }

  addMatch(match: MatchRecord): void {
    this.matches.unshift(match);
    this.saveToDisk();
  }

  updateMatch(id: string, updater: (current: MatchRecord) => MatchRecord): MatchRecord | undefined {
    const index = this.matches.findIndex((m) => m.id === id);
    if (index === -1) return undefined;
    this.matches[index] = updater(this.matches[index]);
    this.saveToDisk();
    return this.matches[index];
  }

  getNotifications(): NotificationItem[] {
    return [...this.notifications].sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
    );
  }

  getNotificationsForActor(uid: string, isAdmin: boolean): NotificationItem[] {
    const all = this.getNotifications();
    return isAdmin ? all : all.filter((n) => n.userId === uid);
  }

  getNotificationById(id: string): NotificationItem | undefined {
    return this.notifications.find((n) => n.id === id);
  }

  addNotification(notification: NotificationItem): void {
    this.notifications.unshift(notification);
    this.saveToDisk();
  }

  markNotificationRead(id: string): NotificationItem | undefined {
    const notif = this.notifications.find((n) => n.id === id);
    if (notif) {
      notif.read = true;
      this.saveToDisk();
    }
    return notif;
  }

  getStats(): DashboardStats {
    const totalLost = this.items.filter((i) => i.reportType === 'lost').length;
    const totalFound = this.items.filter((i) => i.reportType === 'found').length;
    const potentialMatches = this.matches.filter(
      (m) => m.recoveryStatus !== 'successfully_returned',
    ).length;
    const recoveredItems = this.matches.filter(
      (m) => m.recoveryStatus === 'successfully_returned',
    ).length;
    return {
      totalLost,
      totalFound,
      potentialMatches,
      recoveredItems,
    };
  }
}

export const findoraStore = new FindoraStore();
