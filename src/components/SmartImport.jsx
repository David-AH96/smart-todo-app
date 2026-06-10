import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useTodo } from '../context/TodoContext';
import outlookService from '../services/outlookservice';
import { FiMail, FiCheck, FiRefreshCw, FiZap, FiFlag, FiAlertTriangle, FiClock, FiInbox, FiFilter } from 'react-icons/fi';

const CATEGORY_CONFIG = {
  urgent: { label: 'Urgent - Flagged', icon: FiFlag, color: '#F44336', bg: '#FFEBEE', border: '#EF9A9A', emoji: '🔴' },
  high: { label: 'High - !', icon: FiAlertTriangle, color: '#FF9800', bg: '#FFF3E0', border: '#FFCC80', emoji: '🟠' },
  medium: { label: 'Medium - SLA', icon: FiClock, color: '#2196F3', bg: '#E3F2FD', border: '#90CAF9', emoji: '🔵' },
  low: { label: 'Low - General', icon: FiInbox, color: '#4CAF50', bg: '#E8F5E9', border: '#A5D6A7', emoji: '🟢' }
};

function categorizeEmail(email) {
  var text = ((email.subject || '') + ' ' + (email.body || '')).toLowerCase();
  var subject = (email.subject || '');
  if (email.isFlagged) return 'urgent';
  if (subject.includes('!')) return 'high';
  if (text.includes('sla')) return 'medium';
  return 'low';
}

function formatTime(dateStr) {
  if (!dateStr) return '';
  var d = new Date(dateStr);
  var now = new Date();
  var timeStr = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()) {
    return timeStr;
  }
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ', ' + timeStr;
}

export default function SmartImport() {
  var { addTask, tasks, deleteTask, removeTask, updateTask } = useTodo(); 
  var removeTaskFn = deleteTask || removeTask; 
  
  var [connected, setConnected] = useState(false);
  var [connectedUser, setConnectedUser] = useState(null);
  var [error, setError] = useState(null);
  var [scanning, setScanning] = useState(false);
  
  var [rawEmails, setRawEmails] = useState([]); 
  var [categorized, setCategorized] = useState(null);
  var [stats, setStats] = useState(null);
  var [selectedIds, setSelectedIds] = useState(new Set());
  var [importedCount, setImportedCount] = useState(0);
  var [showSuccess, setShowSuccess] = useState(false);
  var [lastScan, setLastScan] = useState(null);
  var [expandedSections, setExpandedSections] = useState({ urgent: true, high: true, medium: false, low: false });
  
  var [autoRefresh, setAutoRefresh] = useState(false);
  var [activeFilters, setActiveFilters] = useState({ urgent: true, high: true, medium: true, low: false });

  var [importedEmailKeys, setImportedEmailKeys] = useState(function() {
    try {
      var saved = localStorage.getItem('smart_imported_emails_v3');
      return saved ? new Set(JSON.parse(saved)) : new Set();
    } catch (e) {
      return new Set();
    }
  });

  var autoRefreshTimer = useRef(null);

  useEffect(function() {
    localStorage.setItem('smart_imported_emails_v3', JSON.stringify(Array.from(importedEmailKeys)));
  }, [importedEmailKeys]);

  useEffect(function() {
    return function() {
      if (autoRefreshTimer.current) clearInterval(autoRefreshTimer.current);
    };
  }, []);

  var connectOutlook = useCallback(async function() {
    setError(null);
    try {
      var result = await outlookService.authenticate();
      if (result.success) {
        setConnected(true);
        setConnectedUser({ name: result.name, email: result.user, totalEmails: result.totalEmails || 0 });
      } else {
        setError(result.error || 'Failed to connect');
      }
    } catch (err) {
      setError('Connection failed: ' + err.message);
    }
  }, []);

  // LIVE FILTERING LOGIC
  useEffect(() => {
    if (!rawEmails || rawEmails.length === 0) {
        setCategorized(null);
        setStats(null);
        return;
    }

    var result = { urgent: [], high: [], medium: [], low: [] };
    var totalShown = 0;

    rawEmails.forEach(function(email) {
      var key = String(email.id);
      
      var alreadyInTodos = false;
      if (tasks && Array.isArray(tasks)) {
        alreadyInTodos = tasks.some(t => String(t.emailId) === key);
      }
      email._isImported = importedEmailKeys.has(key) || alreadyInTodos;

      var cat = categorizeEmail(email);
      
      if (activeFilters[cat]) {
        email._category = cat;
        email._uniqueKey = key;
        result[cat].push(email);
        totalShown++;
      }
    });

    if (totalShown === 0) {
        setCategorized(null);
        setStats(null);
    } else {
        var newStats = {
          total: totalShown,
          urgent: result.urgent.length,
          high: result.high.length,
          medium: result.medium.length,
          low: result.low.length
        };
        setCategorized(result);
        setStats(newStats);
    }
  }, [rawEmails, activeFilters, importedEmailKeys, tasks]);


  var scanEmails = useCallback(async function() {
    setScanning(true);
    setError(null);

    try {
      // 1. FETCH EMAILS FIRST to guarantee we know what is flagged
      var url = 'http://localhost:3001/api/emails?count=200';
      var response = await fetch(url);
      var data = await response.json();
      var emails = data.emails || [];

      var flaggedUrl = 'http://localhost:3001/api/emails/flagged?count=50';
      var flaggedResponse = await fetch(flaggedUrl);
      var flaggedData = await flaggedResponse.json();
      var flaggedEmails = flaggedData.flagged || [];
      
      var flaggedIds = new Set(flaggedEmails.map(e => String(e.id)));

      var allEmailsMap = new Map();
      emails.forEach(function(e) { allEmailsMap.set(String(e.id), e); });
      flaggedEmails.forEach(function(e) {
        var key = String(e.id);
        if (!allEmailsMap.has(key)) {
          e.isFlagged = true;
          allEmailsMap.set(key, e);
        } else {
          allEmailsMap.get(key).isFlagged = true;
        }
      });

      // 2. TWO-WAY SYNC (Auto-Upgrade and Auto-Delete)
      var outlookTasks = (tasks || []).filter(function(t) { return t.source === 'outlook' && t.emailId; });
      var taskIdsToCheck = outlookTasks.map(function(t) { return t.emailId; });

      if (taskIdsToCheck.length > 0) {
        try {
          var statusRes = await fetch('http://localhost:3001/api/emails/check-flags', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ids: taskIdsToCheck })
          });
          var statusData = await statusRes.json();
          
          var keysToRemove = new Set(importedEmailKeys);
          
          outlookTasks.forEach(function(t) {
            var emailId = String(t.emailId);
            var isNowFlagged = false;
            
            // Check both data sources to guarantee we never miss a flag!
            if (statusData.statuses && statusData.statuses[emailId] === true) isNowFlagged = true;
            if (flaggedIds.has(emailId)) isNowFlagged = true;
            
            // CASE A: Was Low/Medium, but is NOW flagged -> AUTO-UPGRADE
            if (t.priority !== 'urgent' && isNowFlagged) {
               if (updateTask) {
                  updateTask({ ...t, priority: 'urgent', tags: [...(t.tags||[]).filter(tag => tag !== t.priority), 'urgent'] });
               }
            }
            
            // CASE B: Was Urgent, but is NO LONGER flagged -> DELETE IT
            if (t.priority === 'urgent' && !isNowFlagged) {
              if (removeTaskFn) {
                removeTaskFn(t.id); 
                keysToRemove.delete(emailId); 
              }
            }
          });
          setImportedEmailKeys(keysToRemove);
        } catch (e) { console.error('Flag sync failed', e); }
      }

      setRawEmails(Array.from(allEmailsMap.values()));
      setLastScan(new Date().toLocaleTimeString());

    } catch (err) {
      setError('Scan failed: ' + err.message);
    }
    setScanning(false);
  }, [importedEmailKeys, tasks, removeTaskFn, updateTask]);

  var toggleSelect = useCallback(function(key, isImported) {
    if (isImported) return;
    setSelectedIds(function(prev) {
      var next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  var selectAllInCategory = useCallback(function(category) {
    if (!categorized) return;
    setSelectedIds(function(prev) {
      var next = new Set(prev);
      categorized[category].forEach(function(e) { 
        if (!e._isImported) next.add(e._uniqueKey); 
      });
      return next;
    });
  }, [categorized]);

  var deselectAllInCategory = useCallback(function(category) {
    if (!categorized) return;
    setSelectedIds(function(prev) {
      var next = new Set(prev);
      categorized[category].forEach(function(e) { next.delete(e._uniqueKey); });
      return next;
    });
  }, [categorized]);

  var importSelected = useCallback(function() {
    if (!categorized) return;
    var count = 0;
    var newlyImportedKeys = new Set(importedEmailKeys);
    
    ['urgent', 'high', 'medium', 'low'].forEach(function(cat) {
      if (categorized[cat]) {
        categorized[cat].forEach(function(email) {
          if (selectedIds.has(email._uniqueKey)) {
            addTask({
              title: email.subject || '(No subject)',
              description: 'From: ' + (email.fromName || email.from) + '\nPreview: ' + (email.body || '').substring(0, 150),
              priority: cat,
              source: 'outlook',
              list: 'From Outlook',
              tags: ['email', cat],
              dueDate: new Date().toISOString().split('T')[0],
              emailId: email.id 
            });
            newlyImportedKeys.add(email._uniqueKey);
            count++;
          }
        });
      }
    });

    setImportedEmailKeys(newlyImportedKeys);
    setImportedCount(count);
    setShowSuccess(true);
    setTimeout(function() { setShowSuccess(false); }, 4000);
    setSelectedIds(new Set());
  }, [categorized, selectedIds, addTask, importedEmailKeys]);

  var importCategory = useCallback(function(category) {
    selectAllInCategory(category);
    setTimeout(function() { importSelected(); }, 100);
  }, [selectAllInCategory, importSelected]);

  var toggleSection = useCallback(function(category) {
    setExpandedSections(function(prev) {
      var next = Object.assign({}, prev);
      next[category] = !prev[category];
      return next;
    });
  }, []);

  var toggleFilter = useCallback(function(category) {
    setActiveFilters(function(prev) {
      var next = Object.assign({}, prev);
      next[category] = !prev[category];
      return next;
    });
  }, []);

  var toggleAutoRefresh = useCallback(function() {
    if (autoRefresh) {
      if (autoRefreshTimer.current) clearInterval(autoRefreshTimer.current);
      autoRefreshTimer.current = null;
      setAutoRefresh(false);
    } else {
      autoRefreshTimer.current = setInterval(function() { scanEmails(); }, 5 * 60 * 1000);
      setAutoRefresh(true);
    }
  }, [autoRefresh, scanEmails]);

  var allSelectedInCategory = function(category) {
    if (!categorized || !categorized[category] || categorized[category].length === 0) return false;
    var importableItems = categorized[category].filter(e => !e._isImported);
    if (importableItems.length === 0) return false;
    return importableItems.every(function(e) { return selectedIds.has(e._uniqueKey); });
  };

  // ─── STYLES ───
  var styles = {
    container: { padding: '24px', maxWidth: '900px', margin: '0 auto' },
    header: { marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
    headerLeft: { flex: 1 },
    headerTitle: { fontSize: '24px', fontWeight: '700', color: '#1a1a1a', margin: '0 0 4px 0', display: 'flex', alignItems: 'center', gap: '10px' },
    headerSub: { fontSize: '14px', color: '#666', margin: 0 },
    headerScanBtn: { background: '#2564cf', color: '#fff', border: 'none', borderRadius: '8px', padding: '10px 24px', fontSize: '14px', fontWeight: '600', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '8px', boxShadow: '0 2px 4px rgba(37,100,207,0.2)' },
    errorBanner: { background: '#FFEBEE', border: '1px solid #EF9A9A', borderRadius: '8px', padding: '12px 16px', marginBottom: '16px', color: '#C62828', fontSize: '14px' },
    successToast: { background: '#E8F5E9', border: '1px solid #A5D6A7', borderRadius: '8px', padding: '12px 16px', marginBottom: '16px', color: '#2E7D32', fontSize: '14px', display: 'flex', alignItems: 'center', gap: '8px' },
    connectCard: { background: '#fff', borderRadius: '12px', border: '1px solid #e0e0e0', padding: '40px', textAlign: 'center', boxShadow: '0 2px 8px rgba(0,0,0,0.06)' },
    connectIcon: { fontSize: '48px', color: '#2564cf', marginBottom: '16px' },
    connectTitle: { fontSize: '18px', fontWeight: '600', marginBottom: '8px', color: '#1a1a1a' },
    connectDesc: { fontSize: '14px', color: '#666', marginBottom: '24px' },
    connectBtn: { background: '#2564cf', color: '#fff', border: 'none', borderRadius: '8px', padding: '12px 32px', fontSize: '15px', fontWeight: '600', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '8px' },
    userBar: { background: '#fff', borderRadius: '10px', border: '1px solid #e0e0e0', padding: '16px 20px', marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' },
    userInfo: { display: 'flex', flexDirection: 'column', gap: '2px' },
    userName: { fontSize: '16px', fontWeight: '600', color: '#1a1a1a' },
    userEmail: { fontSize: '13px', color: '#666' },
    scanBtn: { background: '#2564cf', color: '#fff', border: 'none', borderRadius: '8px', padding: '10px 24px', fontSize: '14px', fontWeight: '600', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '8px' },
    filterBar: { background: '#FAFAFA', borderRadius: '8px', border: '1px solid #E0E0E0', padding: '12px 16px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' },
    filterTitle: { fontSize: '14px', fontWeight: '600', color: '#333', display: 'flex', alignItems: 'center', gap: '6px' },
    filterCheckbox: { cursor: 'pointer', accentColor: '#2564cf' },
    filterLabel: { fontSize: '13px', color: '#555', display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' },
    actionBar: { background: '#fff', borderRadius: '10px', border: '1px solid #e0e0e0', padding: '12px 16px', marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' },
    actionLeft: { display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' },
    actionRight: { display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13px', color: '#888' },
    importBtn: { background: '#2564cf', color: '#fff', border: 'none', borderRadius: '6px', padding: '8px 16px', fontSize: '13px', fontWeight: '600', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' },
    refreshBtn: { background: '#f5f5f5', color: '#333', border: '1px solid #ddd', borderRadius: '6px', padding: '8px 12px', fontSize: '13px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' },
    statsBar: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '10px', marginBottom: '20px' },
    statCard: function(color, bg) { return { background: bg, borderRadius: '10px', padding: '14px 16px', textAlign: 'center', border: '1px solid ' + color + '33' }; },
    statNumber: function(color) { return { fontSize: '28px', fontWeight: '700', color: color }; },
    statLabel: { fontSize: '12px', color: '#666', marginTop: '2px' },
    categorySection: { marginBottom: '16px', borderRadius: '10px', overflow: 'hidden', border: '1px solid #e0e0e0' },
    categoryHeader: function(color, bg) { return { background: bg, padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', borderBottom: '2px solid ' + color }; },
    categoryTitle: function(color) { return { display: 'flex', alignItems: 'center', gap: '8px', fontSize: '15px', fontWeight: '600', color: color }; },
    categoryActions: { display: 'flex', alignItems: 'center', gap: '8px' },
    categoryImportBtn: function(color) { return { background: color, color: '#fff', border: 'none', borderRadius: '5px', padding: '5px 12px', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }; },
    selectAllLabel: { fontSize: '12px', color: '#666', display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' },
    emailList: { background: '#fff' },
    emailCard: function(isImported) { 
        return { padding: '12px 16px', borderBottom: '1px solid #f0f0f0', display: 'flex', alignItems: 'flex-start', gap: '12px', opacity: isImported ? 0.5 : 1, background: isImported ? '#f9f9f9' : '#fff' }; 
    },
    emailCheckbox: { marginTop: '3px', width: '16px', height: '16px', cursor: 'pointer', accentColor: '#2564cf' },
    emailContent: { flex: 1, minWidth: 0 },
    emailTopRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2px' },
    emailSubject: { fontSize: '14px', fontWeight: '600', color: '#1a1a1a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '600px', textDecoration: 'none' },
    emailTime: { fontSize: '12px', color: '#888', whiteSpace: 'nowrap', marginLeft: '12px' },
    emailFrom: { fontSize: '13px', color: '#555', marginBottom: '2px' },
    emailPreview: { fontSize: '12px', color: '#999', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
    emptyState: { padding: '40px 20px', textAlign: 'center', color: '#666', background: '#FAFAFA', borderRadius: '10px', border: '1px dashed #DDD' },
    importedTag: { background: '#E0E0E0', color: '#555', borderRadius: '4px', padding: '2px 6px', fontSize: '10px', fontWeight: '700', marginLeft: '8px', letterSpacing: '0.5px' }
  };

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <div style={styles.headerLeft}>
          <h1 style={styles.headerTitle}><FiZap /> Smart Import</h1>
          <p style={styles.headerSub}>Import emails from Outlook as prioritized tasks</p>
        </div>
        {connected && (
          <button style={styles.headerScanBtn} onClick={scanEmails} disabled={scanning}>
            {scanning ? <><FiRefreshCw className="spin" /> Scanning Outlook...</> : <><FiZap /> Scan Emails</>}
          </button>
        )}
      </div>
      
      {error && <div style={styles.errorBanner}>{error}</div>}
      
      {showSuccess && <div style={styles.successToast}><FiCheck /> Imported {importedCount} tasks successfully!</div>}
      
      {!connected && (
        <div style={styles.connectCard}>
          <div style={styles.connectIcon}><FiMail size={48} /></div>
          <div style={styles.connectTitle}>Connect to Outlook</div>
          <div style={styles.connectDesc}>Read your emails locally via Legacy Outlook for Mac. No Azure, no tokens.</div>
          <button style={styles.connectBtn} onClick={connectOutlook}><FiMail /> Connect Outlook</button>
        </div>
      )}

      {connected && (
        <>
          <div style={styles.userBar}>
            <div style={styles.userInfo}>
              <div style={styles.userName}>{connectedUser && connectedUser.name}</div>
              <div style={styles.userEmail}>{connectedUser && connectedUser.email} &middot; {connectedUser && connectedUser.totalEmails} emails</div>
            </div>
            {rawEmails.length === 0 && (
                <button style={styles.scanBtn} onClick={scanEmails} disabled={scanning}>
                {scanning ? <><FiRefreshCw className="spin" /> Scanning...</> : <><FiZap /> Scan Today's Emails</>}
                </button>
            )}
          </div>
          
          <div style={styles.filterBar}>
            <div style={styles.filterTitle}><FiFilter /> Live Filters:</div>
            {['urgent', 'high', 'medium', 'low'].map(cat => (
              <label key={cat} style={styles.filterLabel}>
                <input 
                  type="checkbox" 
                  style={styles.filterCheckbox}
                  checked={activeFilters[cat]} 
                  onChange={() => toggleFilter(cat)}
                />
                {CATEGORY_CONFIG[cat].emoji} {CATEGORY_CONFIG[cat].label.split(' - ')[0]}
              </label>
            ))}
          </div>
        </>
      )}

      {connected && !categorized && rawEmails.length > 0 && !scanning && (
         <div style={styles.emptyState}>
            <FiCheck size={32} color="#4CAF50" style={{marginBottom: '12px'}}/>
            <h3>All caught up!</h3>
            <p>No new unimported emails match your selected filters.</p>
         </div>
      )}

      {connected && categorized && stats && (
        <>
          <div style={styles.actionBar}>
            <div style={styles.actionLeft}>
              <button style={styles.importBtn} onClick={importSelected} disabled={selectedIds.size === 0}>
                <FiCheck /> Import Selected ({selectedIds.size})
              </button>
              <button style={styles.refreshBtn} onClick={scanEmails} disabled={scanning}>
                <FiRefreshCw /> {scanning ? 'Scanning...' : 'Refresh'}
              </button>
            </div>
            <div style={styles.actionRight}>
              <button 
                style={{...styles.refreshBtn, color: '#C62828', borderColor: '#EF9A9A', background: '#FFEBEE'}} 
                onClick={function() {
                  setImportedEmailKeys(new Set());
                  alert('Memory cleared! Previously imported emails can now be imported again.');
                }}
              >
                Clear Memory
              </button>
              <label style={styles.toggleSwitch} onClick={toggleAutoRefresh}>
                <input type="checkbox" checked={autoRefresh} onChange={toggleAutoRefresh} style={{ cursor: 'pointer' }} />
                Auto-refresh
              </label>
              {lastScan && <span>Last Scan: {lastScan}</span>}
            </div>
          </div>

          <div style={styles.statsBar}>
            <div style={styles.statCard('#2564cf', '#E8EAF6')}>
              <div style={styles.statNumber('#2564cf')}>{stats.total}</div>
              <div style={styles.statLabel}>Total Shown</div>
            </div>
            {['urgent', 'high', 'medium', 'low'].map(cat => {
               if (!activeFilters[cat]) return null;
               return (
                <div key={cat} style={styles.statCard(CATEGORY_CONFIG[cat].color, CATEGORY_CONFIG[cat].bg)}>
                  <div style={styles.statNumber(CATEGORY_CONFIG[cat].color)}>{stats[cat]}</div>
                  <div style={styles.statLabel}>{CATEGORY_CONFIG[cat].label.split(' - ')[0]}</div>
                </div>
               );
            })}
          </div>

          {['urgent', 'high', 'medium', 'low'].map(function(cat) {
            if (!activeFilters[cat] || !categorized[cat] || categorized[cat].length === 0) return null;
            
            var config = CATEGORY_CONFIG[cat];
            var emails = categorized[cat];
            var isExpanded = expandedSections[cat];
            var Icon = config.icon;
            var allSelected = allSelectedInCategory(cat);
            var unimportedCount = emails.filter(e => !e._isImported).length;

            return (
              <div key={cat} style={styles.categorySection}>
                <div style={styles.categoryHeader(config.color, config.bg)} onClick={function() { toggleSection(cat); }}>
                  <div style={styles.categoryTitle(config.color)}>
                    <Icon />
                    {config.emoji} {config.label} ({emails.length})
                    <span style={{ fontSize: '12px', color: '#888', fontWeight: '400' }}>{isExpanded ? '▲' : '▼'}</span>
                  </div>
                  <div style={styles.categoryActions} onClick={function(e) { e.stopPropagation(); }}>
                    <label style={styles.selectAllLabel}>
                      <input type="checkbox" disabled={unimportedCount===0} checked={allSelected && unimportedCount > 0} onChange={function() { if (allSelected) deselectAllInCategory(cat); else selectAllInCategory(cat); }} />
                      All New
                    </label>
                    <button style={styles.categoryImportBtn(unimportedCount > 0 ? config.color : '#CCC')} disabled={unimportedCount===0} onClick={function() { importCategory(cat); }}>
                      Import All New
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div style={styles.emailList}>
                    {emails.map(function(email) {
                      var isImported = email._isImported;
                      return (
                        <div key={email._uniqueKey} style={styles.emailCard(isImported)}>
                          <input
                            type="checkbox"
                            style={styles.emailCheckbox}
                            disabled={isImported}
                            checked={selectedIds.has(email._uniqueKey)}
                            onChange={function() { toggleSelect(email._uniqueKey, isImported); }}
                          />
                          <div style={styles.emailContent}>
                            <div style={styles.emailTopRow}>
                              <div style={styles.emailSubject}>
                                {email.subject}
                                {isImported && <span style={styles.importedTag}>IMPORTED</span>}
                              </div>
                              <div style={styles.emailTime}>{formatTime(email.receivedAt)}</div>
                            </div>
                            <div style={styles.emailFrom}>from: {email.fromName || email.from}</div>
                            <div style={styles.emailPreview}>{(email.body || '').substring(0, 120)}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}
