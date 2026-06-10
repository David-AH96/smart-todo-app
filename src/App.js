import React, { useState, useCallback } from 'react';
import { Routes, Route } from 'react-router-dom';
import Sidebar from './components/sidebar';
import TaskList from './components/TaskList';
import Dashboard from './components/Dashboard';
import NotificationBell from './components/NotificationBell';
import { useTodo } from './context/TodoContext';
import { FiMail, FiMessageSquare, FiZap, FiRefreshCw, FiCheck } from 'react-icons/fi';

// 1. IMPORT YOUR SMART IMPORT AND WEBEX COMPONENTS
import SmartImport from './components/SmartImport';
import WebexImport from './components/WebexImport';

export default function App() {
  const [activeView, setActiveView] = useState('tasks');

  return (
    <div className="app">
      {/* Pass the state to Sidebar so it knows which button to highlight */}
      <Sidebar activeView={activeView} setActiveView={setActiveView} />
      
      <main className="main-content">
        <div className="top-bar">
          <NotificationBell />
        </div>
        
        {/* Render the correct component based on activeView */}
        {activeView === 'tasks' && <TaskList />}
        {activeView === 'dashboard' && <Dashboard />}
        {activeView === 'smart-import' && <SmartImport />}
        
        {/* 2. ADD THE WEBEX COMPONENT HERE */}
        {activeView === 'webex-import' && <WebexImport />}
      </main>
    </div>
  );
}
