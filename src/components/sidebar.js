import React, { useState } from 'react';
import { useTodo } from '../context/TodoContext';
import {
  FiSun, FiStar, FiCalendar, FiMail, FiMessageSquare,
  FiList, FiBarChart2, FiChevronLeft, FiChevronRight, FiZap,
} from 'react-icons/fi';

const listIcons = {
  'My Day': <FiSun />,
  'Important': <FiStar />,
  'Planned': <FiCalendar />,
  'From Outlook': <FiMail />,
  'From Webex': <FiMessageSquare />,
  'All Tasks': <FiList />,
};

export default function Sidebar({ activeView, setActiveView }) {
  const { lists, activeList, setActiveList, tasks } = useTodo();
  const [collapsed, setCollapsed] = useState(false);

  const getCount = (list) => {
    if (list === 'All Tasks') return tasks.filter((t) => !t.completed).length;
    if (list === 'Important')
      return tasks.filter(
        (t) => !t.completed && (t.priority === 'urgent' || t.priority === 'high')
      ).length;
    if (list === 'My Day') {
      const today = new Date().toDateString();
      return tasks.filter(
        (t) => !t.completed && new Date(t.createdAt).toDateString() === today
      ).length;
    }
    return tasks.filter((t) => !t.completed && t.list === list).length;
  };

  return (
    <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`}>
      <div className="sidebar-header">
        {!collapsed && <h2>📋 Smart ToDo</h2>}
        <button
          className="collapse-btn"
          onClick={() => setCollapsed(!collapsed)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <FiChevronRight /> : <FiChevronLeft />}
        </button>
      </div>

      <nav className="sidebar-nav">
        {lists.map((list) => (
          <button
            key={list}
            className={`nav-item ${activeList === list && activeView === 'tasks' ? 'active' : ''}`}
            onClick={() => {
              setActiveList(list);
              setActiveView('tasks');
            }}
          >
            <span className="nav-icon">{listIcons[list] || <FiList />}</span>
            {!collapsed && (
              <>
                <span className="nav-label">{list}</span>
                {getCount(list) > 0 && (
                  <span className="nav-count">{getCount(list)}</span>
                )}
              </>
            )}
          </button>
        ))}

        <div className="nav-divider" />

        <button
          className={`nav-item dashboard-nav ${activeView === 'dashboard' ? 'active' : ''}`}
          onClick={() => setActiveView('dashboard')}
        >
          <span className="nav-icon"><FiBarChart2 /></span>
          {!collapsed && <span className="nav-label">Dashboard</span>}
        </button>

        <button
          className={`nav-item smart-nav ${activeView === 'smart-import' ? 'active' : ''}`}
          onClick={() => setActiveView('smart-import')}
        >
          <span className="nav-icon"><FiZap /></span>
          {!collapsed && <span className="nav-label">Outlook Import</span>}
        </button>

        {/* NEW WEBEX IMPORT BUTTON */}
        <button
          className={`nav-item smart-nav ${activeView === 'webex-import' ? 'active' : ''}`}
          onClick={() => setActiveView('webex-import')}
        >
          <span className="nav-icon"><FiMessageSquare /></span>
          {!collapsed && <span className="nav-label">Webex Import</span>}
        </button>

      </nav>
    </aside>
  );
}
