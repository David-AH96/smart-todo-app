import React, { useState, useEffect, useCallback } from 'react';
import { useTodo } from '../context/TodoContext';
import webexService from '../services/webexService';
import { FiMessageCircle, FiCheck, FiRefreshCw, FiZap, FiBox, FiClock, FiAlertCircle } from 'react-icons/fi';

export default function WebexImport() {
  const { addTask, tasks } = useTodo();
  
  const [connected, setConnected] = useState(false);
  const [connectedUser, setConnectedUser] = useState(null);
  const [error, setError] = useState(null);
  const [scanning, setScanning] = useState(false);
  
  const [parsedTasks, setParsedTasks] = useState([]);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [showSuccess, setShowSuccess] = useState(false);
  const [importedCount, setImportedCount] = useState(0);
  
  // NEW: State for selected timeframe (1 = Today, 7 = 1 Week, 30 = 1 Month)
  const [timeframe, setTimeframe] = useState(1);

  useEffect(() => {
    if (webexService.isConnected && webexService.userInfo) {
      setConnected(true);
      setConnectedUser(webexService.userInfo);
    }
  }, []);

  const connectWebex = useCallback(async () => {
    setError(null);
    try {
      const result = await webexService.authenticate();
      if (result.success) {
        setConnected(true);
        setConnectedUser({ name: result.name, email: result.user });
      } else {
        setError(result.error || 'Failed to connect to Webex');
      }
    } catch (err) {
      setError('Connection failed: ' + err.message);
    }
  }, []);

  const scanWebex = useCallback(async () => {
    setScanning(true);
    setError(null);

    try {
      // Pass the selected timeframe into the extraction service!
      const extractedTasks = await webexService.extractTasksFromMessages(timeframe);
      
      const newTasks = extractedTasks.filter(webexTask => {
        const alreadyImported = tasks && tasks.some(t => String(t.webexMessageId) === String(webexTask.webexMessageId));
        return !alreadyImported;
      });

      setParsedTasks(newTasks);
      const allIds = new Set(newTasks.map(t => t.webexMessageId));
      setSelectedIds(allIds);

    } catch (err) {
      setError('Failed to scan Webex: ' + err.message);
    }
    setScanning(false);
  }, [tasks, timeframe]);

  const toggleSelect = useCallback((id) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const importSelected = useCallback(() => {
    let count = 0;
    
    parsedTasks.forEach(task => {
      if (selectedIds.has(task.webexMessageId)) {
        addTask({
          title: task.title,
          description: task.description,
          priority: task.priority || 'medium',
          source: 'webex',
          list: 'From Webex',
          tags: task.tags || ['webex'],
          webexMessageId: task.webexMessageId,
          dueDate: task.dueDate || new Date().toISOString().split('T')[0],
          reminder: task.reminder || null 
        });
        count++;
      }
    });

    setImportedCount(count);
    setShowSuccess(true);
    setTimeout(() => setShowSuccess(false), 4000);
    setParsedTasks(prev => prev.filter(t => !selectedIds.has(t.webexMessageId)));
    setSelectedIds(new Set());
  }, [parsedTasks, selectedIds, addTask]);

  // ─── STYLES ───
  const styles = {
    container: { padding: '24px', maxWidth: '900px', margin: '0 auto' },
    header: { marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
    headerLeft: { flex: 1 },
    headerTitle: { fontSize: '24px', fontWeight: '700', color: '#1a1a1a', margin: '0 0 4px 0', display: 'flex', alignItems: 'center', gap: '10px' },
    headerSub: { fontSize: '14px', color: '#666', margin: 0 },
    headerActions: { display: 'flex', alignItems: 'center', gap: '12px' },
    timeSelect: { padding: '8px 12px', borderRadius: '8px', border: '1px solid #ddd', fontSize: '14px', fontWeight: '500', outline: 'none', cursor: 'pointer', background: '#fff' },
    headerScanBtn: { background: '#00bCEB', color: '#fff', border: 'none', borderRadius: '8px', padding: '10px 24px', fontSize: '14px', fontWeight: '600', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '8px', boxShadow: '0 2px 4px rgba(0,188,235,0.2)' },
    errorBanner: { background: '#FFEBEE', border: '1px solid #EF9A9A', borderRadius: '8px', padding: '12px 16px', marginBottom: '16px', color: '#C62828', fontSize: '14px' },
    successToast: { background: '#E8F5E9', border: '1px solid #A5D6A7', borderRadius: '8px', padding: '12px 16px', marginBottom: '16px', color: '#2E7D32', fontSize: '14px', display: 'flex', alignItems: 'center', gap: '8px' },
    connectCard: { background: '#fff', borderRadius: '12px', border: '1px solid #e0e0e0', padding: '40px', textAlign: 'center', boxShadow: '0 2px 8px rgba(0,0,0,0.06)' },
    connectIcon: { fontSize: '48px', color: '#00bCEB', marginBottom: '16px' }, 
    connectTitle: { fontSize: '18px', fontWeight: '600', marginBottom: '8px', color: '#1a1a1a' },
    connectDesc: { fontSize: '14px', color: '#666', marginBottom: '24px' },
    connectBtn: { background: '#00bCEB', color: '#fff', border: 'none', borderRadius: '8px', padding: '12px 32px', fontSize: '15px', fontWeight: '600', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '8px' },
    userBar: { background: '#fff', borderRadius: '10px', border: '1px solid #e0e0e0', padding: '16px 20px', marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' },
    userInfo: { display: 'flex', flexDirection: 'column', gap: '2px' },
    userName: { fontSize: '16px', fontWeight: '600', color: '#1a1a1a' },
    userEmail: { fontSize: '13px', color: '#666' },
    actionBar: { background: '#fff', borderRadius: '10px', border: '1px solid #e0e0e0', padding: '12px 16px', marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
    importBtn: { background: '#00bCEB', color: '#fff', border: 'none', borderRadius: '6px', padding: '8px 16px', fontSize: '13px', fontWeight: '600', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' },
    emptyState: { padding: '40px 20px', textAlign: 'center', color: '#666', background: '#FAFAFA', borderRadius: '10px', border: '1px dashed #DDD' },
    taskList: { display: 'flex', flexDirection: 'column', gap: '12px' },
    taskCard: { background: '#fff', border: '1px solid #e0e0e0', borderRadius: '8px', padding: '16px', display: 'flex', gap: '16px', alignItems: 'flex-start', transition: 'border 0.2s', position: 'relative' },
    urgentCard: { borderColor: '#EF9A9A', background: '#FFEBEE' },
    checkbox: { marginTop: '4px', width: '18px', height: '18px', cursor: 'pointer', accentColor: '#00bCEB' },
    taskContent: { flex: 1 },
    taskTitle: { fontSize: '15px', fontWeight: '600', color: '#333', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' },
    taskDesc: { fontSize: '13px', color: '#666', whiteSpace: 'pre-wrap', marginBottom: '12px', background: 'rgba(255,255,255,0.6)', padding: '8px', borderRadius: '6px', border: '1px solid rgba(0,0,0,0.05)', fontFamily: 'monospace' },
    tagContainer: { display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' },
    tag: { background: '#E3F2FD', color: '#1565C0', fontSize: '11px', padding: '2px 8px', borderRadius: '12px', fontWeight: '600' },
    urgentTag: { background: '#F44336', color: '#FFF' },
    reminderBadge: { display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: '#F57C00', background: '#FFF3E0', padding: '2px 8px', borderRadius: '12px', fontWeight: '600' }
  };

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <div style={styles.headerLeft}>
          <h1 style={styles.headerTitle}><FiMessageCircle /> Webex Smart Import</h1>
          <p style={styles.headerSub}>Auto-extract action items and detect mentions from recent chats</p>
        </div>
        
        {/* NEW TIMEFRAME SELECTOR */}
        {connected && (
          <div style={styles.headerActions}>
            <select 
              value={timeframe} 
              onChange={(e) => setTimeframe(Number(e.target.value))} 
              style={styles.timeSelect}
            >
              <option value={1}>Today</option>
              <option value={7}>1 Week</option>
              <option value={30}>1 Month</option>
            </select>
            <button style={styles.headerScanBtn} onClick={scanWebex} disabled={scanning}>
              {scanning ? <><FiRefreshCw className="spin" /> Scanning Webex...</> : <><FiZap /> Scan Webex</>}
            </button>
          </div>
        )}
      </div>

      {error && <div style={styles.errorBanner}>{error}</div>}
      {showSuccess && <div style={styles.successToast}><FiCheck /> Imported {importedCount} tasks successfully!</div>}

      {!connected && (
        <div style={styles.connectCard}>
          <div style={styles.connectIcon}><FiMessageCircle size={48} /></div>
          <div style={styles.connectTitle}>Connect to Webex</div>
          <div style={styles.connectDesc}>Securely sync with your Webex account via Personal Access Token.</div>
          <button style={styles.connectBtn} onClick={connectWebex}><FiMessageCircle /> Connect Webex</button>
        </div>
      )}

      {connected && (
        <>
          <div style={styles.userBar}>
            <div style={styles.userInfo}>
              <div style={styles.userName}>{connectedUser?.name}</div>
              <div style={styles.userEmail}>{connectedUser?.email}</div>
            </div>
            {parsedTasks.length === 0 && (
                <button style={{...styles.headerScanBtn, boxShadow: 'none', background: '#f0f0f0', color: '#333'}} onClick={scanWebex} disabled={scanning}>
                  {scanning ? <><FiRefreshCw className="spin" /> Scanning...</> : <><FiZap /> Scan Chats</>}
                </button>
            )}
          </div>

          {parsedTasks.length > 0 && (
            <div style={styles.actionBar}>
              <button style={styles.importBtn} onClick={importSelected} disabled={selectedIds.size === 0}>
                <FiCheck /> Import Selected ({selectedIds.size})
              </button>
              <div style={{ fontSize: '13px', color: '#888' }}>
                Found {parsedTasks.length} pending action items
              </div>
            </div>
          )}

          {parsedTasks.length === 0 && !scanning && (
            <div style={styles.emptyState}>
              <FiBox size={32} color="#AAA" style={{marginBottom: '12px'}}/>
              <h3>No Action Items Found</h3>
              <p>We scanned your selected timeframe but didn't find any pending requests.</p>
            </div>
          )}

          <div style={styles.taskList}>
            {parsedTasks.map(task => {
              const isUrgent = task.priority === 'urgent';
              return (
                <div key={task.webexMessageId} style={{...styles.taskCard, ...(isUrgent ? styles.urgentCard : {})}}>
                  <input 
                    type="checkbox" 
                    style={styles.checkbox}
                    checked={selectedIds.has(task.webexMessageId)}
                    onChange={() => toggleSelect(task.webexMessageId)}
                  />
                  <div style={styles.taskContent}>
                    <div style={styles.taskTitle}>
                      {isUrgent && <FiAlertCircle color="#F44336" />}
                      {task.title}
                    </div>
                    
                    <div style={styles.taskDesc}>{task.description}</div>
                    
                    <div style={styles.tagContainer}>
                      <span style={{...styles.tag, ...(isUrgent ? styles.urgentTag : {})}}>
                        {task.priority.toUpperCase()}
                      </span>
                      {task.tags.map(tag => (
                        <span key={tag} style={{...styles.tag, background: isUrgent ? '#FFCDD2' : '#F5F5F5', color: isUrgent ? '#C62828' : '#555'}}>{tag}</span>
                      ))}
                      
                      {task.reminder && (
                        <span style={styles.reminderBadge}>
                          <FiClock /> +15m Reminder
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
