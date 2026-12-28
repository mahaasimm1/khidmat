// Unread notifications count for the tab badge. Refreshes on login, when the
// app comes back to the foreground, and when a push arrives.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { listNotifications } from '../api/notifications';

const NotificationsContext = createContext({ unreadCount: 0, refreshUnread: async () => {}, setUnreadCount: () => {} });

export function NotificationsProvider({ children }) {
  const [unreadCount, setUnreadCount] = useState(0);

  const refreshUnread = useCallback(async () => {
    try {
      const data = await listNotifications();
      setUnreadCount(data.unread_count || 0);
      return data;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    refreshUnread();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshUnread();
    });
    return () => sub.remove();
  }, [refreshUnread]);

  const value = useMemo(() => ({ unreadCount, refreshUnread, setUnreadCount }), [unreadCount, refreshUnread]);
  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotifications() {
  return useContext(NotificationsContext);
}
