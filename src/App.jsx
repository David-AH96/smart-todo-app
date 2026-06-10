// 1. Add the import at the top of App.jsx
import WebexImport from './components/WebexImport';
// ... other imports

// 2. Down in your render logic, add the condition for Webex Import:
<main className="main-content">
  {activeTab === 'Smart Import' && <SmartImport />}
  
  {/* ADD THIS LINE: */}
  {activeTab === 'Webex Import' && <WebexImport />}
  
  {/* ... your other tabs like Dashboard, TaskList, etc. */}
</main>


import React, { useState, useCallback } from 'react';
import { Routes, Route } from 'react-router-dom';
import SmartImport from './components/SmartImport';
import Sidebar from './components/Sidebar';
import TaskList from './components/TaskList';
import Dashboard from './components/Dashboard';
import NotificationBell from './components/NotificationBell';
import { useTodo } from './context/TodoContext';
import { FiMail, FiMessageSquare, FiZap, FiRefreshCw, FiCheck } from 'react-icons/fi';
import SmartImport from './components/SmartImport';

export default function App() {
  const [activeView, setActiveView] = useState('tasks');

  return (
    <div className="app">
      <Sidebar activeView={activeView} setActiveView={setActiveView} />
      <main className="main-content">
        <div className="top-bar">
          <NotificationBell />
        </div>
        {activeView === 'tasks' && <TaskList />}
        {activeView === 'dashboard' && <Dashboard />}
        {activeView === 'smart-import' && <SmartImport />}
      </main>
    </div>
  );
}