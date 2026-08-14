import React, { createContext, useContext, useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { apiFetch } from "@/lib/api";

interface Notification {
  id: string;
  title: string;
  description?: string;
  type: string;
  completedAt: Date;
}

interface NotificationContextType {
  notifications: Notification[];
  addNotification: (n: Notification) => void;
  clearNotifications: () => void;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const { user, getIdToken } = useAuth();

  // load persisted notifications from server on mount
  useEffect(() => {
    if (!user) {
      setNotifications([]);
      return;
    }
    (async () => {
      try {
        const token = await getIdToken?.();
        if (!token) return;
        const res = await apiFetch('/api/notifications', { headers: { Authorization: `Bearer ${token}` } });
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data)) {
          try {
            const saved = JSON.parse(localStorage.getItem(`agentcoolie:app-preferences:${user.uid}`) || "{}");
            if (saved.notifications === false) {
              setNotifications([]);
              return;
            }
          } catch {
            // Default to enabled when local preferences are unavailable.
          }
          // transform rows
          const rows = data.map((r: any) => ({ id: r.id, title: r.message.slice(0,40), description: r.message, type: r.type, completedAt: r.delivered_at ? new Date(r.delivered_at) : new Date(r.created_at) } as Notification));
          setNotifications(rows);
        }
      } catch (err) {
        // ignore
      }
    })();
  }, [user?.uid, getIdToken]);

  const addNotification = (n: Notification) => {
    setNotifications((prev) => [n, ...prev.filter((x) => x.id !== n.id)]);
  };

  const clearNotifications = async () => {
    const response = await apiFetch('/api/notifications', { method: 'DELETE' });
    if (response.ok) setNotifications([]);
  };

  return (
    <NotificationContext.Provider value={{ notifications, addNotification, clearNotifications }}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotification() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error("useNotification must be used within NotificationProvider");
  return ctx;
}
