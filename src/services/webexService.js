// ─── Webex Teams Integration: 2-Minute Overlap, Tag & Flag Detection ───

import { parseMessageForTasks } from './smartParser';

const API_BASE = 'http://localhost:3001/api/webex';

// BULLETPROOF DATE FORMATTER
function safeExtractTime(isoString) {
  if (!isoString) return 'Unknown Time';
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return 'Unknown Time';
    return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  } catch (e) {
    return 'Unknown Time';
  }
}

class WebexService {
  constructor() {
    this.isConnected = false;
    this.userInfo = null;
  }

  async authenticate() {
    try {
      var res = await fetch(API_BASE + '/profile');
      var data = await res.json();
      
      if (data.connected) {
        this.isConnected = true;
        this.userInfo = data; 
        return { success: true, user: data.email, name: data.name };
      }
      return { success: false, error: data.error || 'Webex not connected.' };
    } catch (err) {
      return { success: false, error: 'Cannot reach backend. Is server.js running?' };
    }
  }

  // Passing the timeframe 'days' to backend
  async fetchRecentMessages(days = 1) {
    if (!this.isConnected) await this.authenticate();
    
    var res = await fetch(API_BASE + `/sync?days=${days}`);
    if (!res.ok) throw new Error('Failed to fetch Webex messages from backend');
    var data = await res.json();
    return data.messages || [];
  }

  async extractTasksFromMessages(days = 1) {
    const messages = await this.fetchRecentMessages(days);
    if (messages.length === 0) return [];

    // 1. SAFE SORTING
    messages.sort((a, b) => {
      let dateA = 0, dateB = 0;
      try { if (a.receivedAt) dateA = new Date(a.receivedAt).getTime() || 0; } catch(e){}
      try { if (b.receivedAt) dateB = new Date(b.receivedAt).getTime() || 0; } catch(e){}
      return dateA - dateB;
    });

    const bundles = [];
    let currentBundle = [messages[0]];

    // 2. SAFE 2-MINUTE SLIDING WINDOW ALGORITHM
    for (let i = 1; i < messages.length; i++) {
      const prevMsg = currentBundle[currentBundle.length - 1];
      const currMsg = messages[i];
      
      let timeDiffMins = 999; 
      
      try {
        const prevDate = prevMsg.receivedAt ? new Date(prevMsg.receivedAt).getTime() : NaN;
        const currDate = currMsg.receivedAt ? new Date(currMsg.receivedAt).getTime() : NaN;
        if (!isNaN(prevDate) && !isNaN(currDate)) {
          timeDiffMins = (currDate - prevDate) / 60000;
        }
      } catch(e) {
        console.warn("Skipping bad date math on messages");
      }

      if (timeDiffMins <= 2) {
        currentBundle.push(currMsg);
      } else {
        bundles.push(currentBundle);
        currentBundle = [currMsg];
      }
    }
    if (currentBundle.length > 0) bundles.push(currentBundle); 

    const allTasks = [];
    const myId = this.userInfo?.id;
    const myFirstName = this.userInfo?.name ? this.userInfo.name.split(' ')[0] : 'Me';

    // 3. PROCESS BUNDLES
    bundles.forEach(bundle => {
      try {
        let isTagged = false;
        let isFlaggedInWebex = false;
        let combinedText = '';
        let previewLines = [];
        let senders = new Set();
        
        let latestMessageId = bundle[bundle.length - 1].id;
        
        let bundleTime = new Date().toISOString();
        try {
           if (bundle[bundle.length - 1].receivedAt) {
              const checkDate = new Date(bundle[bundle.length - 1].receivedAt);
              if (!isNaN(checkDate.getTime())) bundleTime = checkDate.toISOString();
           }
        } catch(e) {}

        // Compile the bundle text
        bundle.forEach(msg => {
          if (!msg.text) return; 
          
          combinedText += msg.text + ' ';
          senders.add(msg.fromName.split(' ')[0]); 
          
          let timeStr = safeExtractTime(msg.receivedAt);
          
          // Add a visual indicator if it's flagged in Webex
          let flagIcon = msg.isFlagged ? '🚩 ' : '';
          previewLines.push(`[${timeStr}] ${msg.fromName.split(' ')[0]} (${msg.roomTitle}): ${flagIcon}${msg.text.substring(0, 80)}`);
          
          if (msg.mentionedPeople && msg.mentionedPeople.includes(myId)) isTagged = true;
          if (msg.text.toLowerCase().includes(`@${myFirstName.toLowerCase()}`) || msg.text.includes(myFirstName)) isTagged = true;
          if (msg.isFlagged) isFlaggedInWebex = true;
        });

        // SHIELD: Wrap parser to prevent regex crashes
        let parsedTasks = [];
        try {
           parsedTasks = parseMessageForTasks(combinedText, 'webex');
        } catch (parseError) {
           console.warn('SmartParser skipped this text due to error:', combinedText);
        }
        
        const hasParsedAction = parsedTasks && parsedTasks.length > 0;

        // Skip bundle if nothing actionable was found
        if (!isTagged && !hasParsedAction && !isFlaggedInWebex) return;

        // 4. APPLY PRIORITY AND REMINDERS
        let finalPriority = 'medium';
        let reminderTime = null;

        if (isTagged || isFlaggedInWebex) {
          finalPriority = 'urgent';
        } else if (hasParsedAction) {
          finalPriority = parsedTasks[0].priority || 'medium'; 
        }

        // Apply a 15-minute reminder if tagged
        if (isTagged) {
          try {
            reminderTime = new Date(Date.now() + 15 * 60000).toISOString();
          } catch(e) {}
        }

        let title = `Webex Action Item`;
        if (isTagged) title = `Respond to Tag from ${Array.from(senders).join(', ')}`;
        else if (isFlaggedInWebex) title = `Flagged Webex Message from ${Array.from(senders).join(', ')}`;
        else if (hasParsedAction) title = parsedTasks[0]?.title;
          
        if (bundle.length > 1) {
          title = `[${bundle.length} Pings] ` + title;
        }

        allTasks.push({
          title: title,
          description: previewLines.join('\n'), 
          priority: finalPriority,
          list: 'From Webex',
          source: 'webex',
          tags: ['webex', 'chat', ...(isTagged ? ['tagged'] : []), ...(isFlaggedInWebex ? ['flagged'] : [])],
          webexMessageId: latestMessageId,
          receivedAt: bundleTime,
          reminder: reminderTime,
          dueDate: new Date().toISOString().split('T')[0]
        });
      } catch (bundleError) {
         console.warn("Skipped a corrupt message bundle", bundleError);
      }
    });

    return allTasks.reverse(); 
  }

  disconnect() {
    this.isConnected = false;
    this.userInfo = null;
  }
}

export default new WebexService();
