import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellRing, CheckCheck } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { playNotificationSound, subscribeToPushNotifications } from '../lib/notifications';

interface NotificationRow {
  _id: string;
  title: string;
  message: string;
  orderId?: string;
  orderNumber?: string;
  isRead: boolean;
  createdAt: string;
}

export const NotificationBell: React.FC<{ role: 'ADMIN' | 'PRODUCTION' | 'CUSTOMER' }> = ({ role }) => {
  const [open, setOpen] = React.useState(false);
  const [pushReady, setPushReady] = React.useState(
    () => typeof Notification !== 'undefined' && Notification.permission === 'granted'
  );
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const seenTopIdRef = React.useRef<string | null>(null);

  const { data } = useQuery({
    queryKey: ['role-notifications', role],
    queryFn: () => apiFetch<{ notifications: NotificationRow[]; unreadCount: number }>('/notifications'),
    refetchInterval: 15000,
  });

  const notifications = data?.notifications || [];
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  // Auto-sync PushSubscription when permission is already granted
  React.useEffect(() => {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      void subscribeToPushNotifications().then((ok) => {
        if (ok) setPushReady(true);
      });
    }
  }, [role]);

  // Play alert chime & show foreground/background notification on new unread item
  React.useEffect(() => {
    const newestUnread = notifications.find((n) => !n.isRead);
    if (!newestUnread) return;
    if (seenTopIdRef.current === null) {
      seenTopIdRef.current = newestUnread._id;
      return;
    }
    if (newestUnread._id !== seenTopIdRef.current) {
      seenTopIdRef.current = newestUnread._id;
      playNotificationSound();
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted' && document.hidden) {
        try {
          new Notification(newestUnread.title, {
            body: newestUnread.message,
            icon: '/pwa-192.png',
          });
        } catch {}
      }
    }
  }, [notifications]);

  const markReadMutation = useMutation({
    mutationFn: () => apiFetch('/notifications/read-all', { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['role-notifications', role] });
      queryClient.invalidateQueries({ queryKey: ['admin-notifications'] });
    },
  });

  const handleEnablePush = async () => {
    playNotificationSound();
    const ok = await subscribeToPushNotifications();
    setPushReady(ok);
  };

  const getTargetPath = (n: NotificationRow) => {
    if (role === 'ADMIN') return n.orderId ? `/admin/orders/${n.orderId}` : '/admin/orders';
    if (role === 'PRODUCTION') return '/production/orders';
    return n.orderId ? `/orders/${n.orderId}` : '/orders';
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Notifications"
        className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-xl border border-[#E4E7EC] bg-white hover:bg-gray-50 flex items-center justify-center"
      >
        <Bell className="w-4 h-4 text-[#17212B]" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#F58220] text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-40"
            aria-hidden="true"
            onClick={() => setOpen(false)}
          />
          <div className="fixed inset-x-3 top-16 sm:inset-x-auto sm:absolute sm:right-0 sm:top-12 sm:w-80 bg-white border border-[#E4E7EC] rounded-2xl shadow-xl z-50 overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-[#E4E7EC] flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#17212B]">Alerts ({unreadCount} unread)</span>
            <div className="flex items-center gap-2">
              {!pushReady && typeof Notification !== 'undefined' && Notification.permission !== 'denied' && (
                <button
                  type="button"
                  onClick={handleEnablePush}
                  className="text-[11px] font-bold text-[#C45E08] inline-flex items-center gap-1 bg-orange-50 px-2 py-0.5 rounded-md"
                >
                  <BellRing className="w-3 h-3" /> Enable Sound &amp; Push
                </button>
              )}
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => markReadMutation.mutate()}
                  className="text-[11px] font-bold text-[#287A38] inline-flex items-center gap-1"
                >
                  <CheckCheck className="w-3.5 h-3.5" /> Read
                </button>
              )}
            </div>
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-[#E4E7EC]">
            {notifications.length === 0 ? (
              <p className="p-4 text-xs text-gray-500 text-center">No notifications yet.</p>
            ) : (
              notifications.slice(0, 15).map((n) => (
                <button
                  key={n._id}
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    navigate(getTargetPath(n));
                  }}
                  className={`w-full text-left px-3.5 py-2.5 hover:bg-gray-50 space-y-0.5 ${
                    !n.isRead ? 'bg-orange-50/50' : ''
                  }`}
                >
                  <p className="text-xs font-bold text-[#17212B] truncate">{n.title}</p>
                  <p className="text-[11px] text-gray-600 line-clamp-2">{n.message}</p>
                  <p className="text-[10px] text-gray-400">{new Date(n.createdAt).toLocaleString('en-IN')}</p>
                </button>
              ))
            )}
          </div>
        </div>
        </>
      )}
    </div>
  );
};
