import { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';
import api, { getSocketUrl } from '../services/api';

const SocketContext = createContext({ socket: null, notifications: [], unreadCount: 0, refreshNotifications: async () => {} });

export function SocketProvider({ children }) {
  const { user, setNotice } = useAuth();
  const [socket, setSocket] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  async function refreshNotifications() {
    if (!user) return;
    try {
      const { data } = await api.get('/notifications');
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount ?? (data.notifications || []).filter(n => !n.read).length);
    } catch {
      // Ignore transient poll errors
    }
  }

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      setUnreadCount(0);
      setSocket(prev => {
        prev?.disconnect();
        return null;
      });
      return undefined;
    }

    void refreshNotifications();
    const client = io(getSocketUrl(), {
      withCredentials: true,
      transports: ['websocket', 'polling']
    });

    client.on('notification:new', item => {
      setNotifications(prev => [item, ...prev].slice(0, 50));
      setUnreadCount(count => count + 1);
      setNotice({ message: `${item.title}: ${item.message}` });
    });

    setSocket(client);
    return () => {
      client.disconnect();
      setSocket(null);
    };
  }, [user?._id]);

  return (
    <SocketContext.Provider value={{ socket, notifications, setNotifications, unreadCount, setUnreadCount, refreshNotifications }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  return useContext(SocketContext);
}
