import React, { useState } from 'react';
import { useTodo } from '../context/TodoContext';
import { FiBell } from 'react-icons/fi';
import { formatDistanceToNow } from 'date-fns';

export default function NotificationBell() {
  const { notifications, dismissNotification } = useTodo();
  const [open, setOpen] = useState(false);

  return (
    <div className="notification-bell">
      <button className="bell-btn" onClick={() => setOpen(!open)}>
        <FiBell />
        {notifications.length > 0 && (
          <span className="bell-badge">{notifications.length}</span>
        )}
      </button>

      {open && (
        <div className="notification-dropdown">
          <h4>Notifications</h4>
          {notifications.length === 0 ? (
            <p className="no-notifs">No notifications 🎉</p>
          ) : (
            notifications.map((n) => (
              <div key={n.id} className={`notif-item ${n.type}`}>
                <p>{n.message}</p>
                <span className="notif-time">
                  {formatDistanceToNow(new Date(n.timestamp))} ago
                </span>
                <button onClick={() => dismissNotification(n.id)}>Dismiss</button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}