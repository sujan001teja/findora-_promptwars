import { Bell, Check, ExternalLink } from 'lucide-react';
import { NotificationItem } from '../types/findora';

interface NotificationsPanelProps {
  notifications: NotificationItem[];
  onMarkRead: (id: string) => void;
  onOpenMatch: (matchId: string) => void;
}

const TYPE_LABEL: Record<NotificationItem['type'], string> = {
  potential_match: 'Potential Match',
  verification_request: 'Verification Request',
  verification_update: 'Verification Update',
  recovery_progress: 'Recovery Progress',
};

export function NotificationsPanel({
  notifications,
  onMarkRead,
  onOpenMatch,
}: NotificationsPanelProps) {
  if (notifications.length === 0) {
    return (
      <div className="bg-white border border-[#E5DFD2] rounded-xl p-12 text-center">
        <Bell className="w-6 h-6 text-[#555E59] mx-auto mb-2.5" />
        <p className="text-base font-semibold text-[#1E2421]">No recovery notifications yet</p>
        <p className="text-sm text-[#555E59] mt-1">
          Potential matches, verification updates, and handover confirmations will appear here.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white border border-[#E5DFD2] rounded-xl divide-y divide-[#E5DFD2]">
      {notifications.map((n) => (
        <div
          key={n.id}
          className={`p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
            !n.read ? 'bg-[#ECF3EE]/65' : 'bg-white'
          }`}
        >
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#555E59]">
              <span className="font-semibold text-[#173D32]">{TYPE_LABEL[n.type]}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {new Date(n.createdAt).toLocaleDateString()}
              </span>
              {!n.read && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[#173D32]">Unread</span>
                </>
              )}
            </div>
            <h3 className="text-base font-semibold text-[#1E2421]">{n.title}</h3>
            <p className="text-sm text-[#555E59] leading-relaxed max-w-2xl">{n.message}</p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {n.matchId && (
              <button
                type="button"
                onClick={() => onOpenMatch(n.matchId!)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#173D32] bg-[#DCE9DF] hover:bg-[#C3DAC9] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Open Match
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            )}
            {!n.read && (
              <button
                type="button"
                onClick={() => onMarkRead(n.id)}
                className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-medium text-[#555E59] hover:text-[#1E2421] border border-[#E5DFD2] bg-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                Mark read
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
