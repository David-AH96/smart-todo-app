import { parseMessageForTasks } from './smartParser';

const API_BASE = 'http://localhost:3001/api';

const HIGH_KEYWORDS = [
  'urgent',
  'asap',
  'critical',
  'emergency',
  'p0',
  'sev1',
  'sev 1',
  'blocker',
  'immediately',
  'action required'
];

const MEDIUM_KEYWORDS = [
  'sla',
  'sla missed',
  'sla breach',
  'overdue',
  'deadline missed',
  'deadline passed',
  'escalation',
  'past due',
  'response time exceeded',
  'breach',
  'missed'
];

function toText(value) {
  return (value || '').toLowerCase();
}

class OutlookService {
  constructor() {
    this.isConnected = false;
    this.userInfo = null;
  }

  async authenticate() {
    try {
      const res = await fetch(`${API_BASE}/health`);
      const data = await res.json();

      if (!data.connected) {
        return {
          success: false,
          error: data.error || 'Outlook not connected'
        };
      }

      this.isConnected = true;

      const profileRes = await fetch(`${API_BASE}/profile`);
      this.userInfo = await profileRes.json();

      return {
        success: true,
        user: this.userInfo.email,
        name: this.userInfo.name
      };
    } catch (err) {
      return {
        success: false,
        error: 'Cannot reach backend. Run: cd ~/smart-todo-backend && node server.js'
      };
    }
  }

  async fetchRecentEmails(count = 100) {
    const res = await fetch(`${API_BASE}/emails?count=${count}`);
    if (!res.ok) {
      throw new Error('Failed to fetch emails');
    }
    const data = await res.json();
    return data.emails || [];
  }

  async fetchFlaggedEmails(count = 10) {
    const capped = Math.min(parseInt(count || 10, 10), 10);
    const res = await fetch(`${API_BASE}/emails/flagged?count=${capped}`);
    if (!res.ok) {
      throw new Error('Failed to fetch flagged emails');
    }
    const data = await res.json();
    return data.flagged || [];
  }

  async searchEmails(query, count = 20) {
    const res = await fetch(
      `${API_BASE}/emails/search?q=${encodeURIComponent(query)}&count=${count}`
    );
    if (!res.ok) {
      throw new Error('Search failed');
    }
    const data = await res.json();
    return data.results || [];
  }

  async getUnreadCount() {
    const res = await fetch(`${API_BASE}/unread-count`);
    if (!res.ok) {
      throw new Error('Failed to fetch unread count');
    }
    const data = await res.json();
    return data.unreadCount || 0;
  }

  isToday(dateStr) {
    if (!dateStr) return false;
    const d = new Date(dateStr);
    const now = new Date();
    return (
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate()
    );
  }

  categorizeEmail(email) {
    const subject = email.subject || '';
    const text = toText(`${email.subject || ''} ${email.body || ''}`);

    // 1. Flagged => urgent
    if (email.isFlagged) return 'urgent';

    // 2. ! or urgent keywords => high
    if (subject.includes('!')) return 'high';
    if (HIGH_KEYWORDS.some(k => text.includes(k))) return 'high';

    // 3. SLA / overdue / breach => medium
    if (MEDIUM_KEYWORDS.some(k => text.includes(k))) return 'medium';

    // 4. Remaining => low
    return 'low';
  }

  async fetchAllAndCategorize() {
    const todaysEmails = await this.fetchRecentEmails(100);
    const flaggedEmails = await this.fetchFlaggedEmails(10);

    const flaggedIds = new Set(flaggedEmails.map(e => e.id));

    const result = {
      urgent: [],
      high: [],
      medium: [],
      low: []
    };

    todaysEmails.forEach(email => {
      if (flaggedIds.has(email.id)) {
        email.isFlagged = true;
      }

      const category = this.categorizeEmail(email);
      email.category = category;
      result[category].push(email);
    });

    ['urgent', 'high', 'medium', 'low'].forEach(key => {
      result[key].sort((a, b) => new Date(b.receivedAt) - new Date(a.receivedAt));
    });

    return {
      ...result,
      stats: {
        total: result.urgent.length + result.high.length + result.medium.length + result.low.length,
        urgent: result.urgent.length,
        high: result.high.length,
        medium: result.medium.length,
        low: result.low.length
      }
    };
  }

  async extractTasksFromEmails() {
    const data = await this.fetchAllAndCategorize();
    const allEmails = [...data.urgent, ...data.high, ...data.medium, ...data.low];
    const allTasks = [];

    allEmails.forEach(email => {
      const combinedText = `${email.subject || ''} ${email.body || ''}`;
      const parsed = parseMessageForTasks(combinedText, 'outlook');

      if (parsed.length === 0) {
        parsed.push({
          title: email.subject || '(No subject)',
          priority: email.category,
          source: 'outlook',
          dueDate: null,
          tags: ['email', email.category]
        });
      }

      parsed.forEach(task => {
        allTasks.push({
          ...task,
          description: `From: ${email.fromName || ''} (${email.from || ''})`,
          list: 'From Outlook',
          tags: [...(task.tags || []), 'email'],
          emailId: email.id,
          category: email.category
        });
      });
    });

    return allTasks;
  }

  async extractTasksFromFlaggedEmails() {
    const flagged = await this.fetchFlaggedEmails(10);
    return flagged.map(email => ({
      title: email.subject || '(No subject)',
      description: `From: ${email.fromName || ''} (${email.from || ''})\nFlagged in Outlook`,
      priority: 'urgent',
      source: 'outlook',
      dueDate: email.dueDate || null,
      list: 'From Outlook',
      tags: ['flagged', 'email', 'urgent'],
      outlookEmailId: email.id
    }));
  }

  async toggleFlag(emailId, flagged) {
    const res = await fetch(`${API_BASE}/emails/${emailId}/flag`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ flagged })
    });
    return res.json();
  }

  disconnect() {
    this.isConnected = false;
    this.userInfo = null;
  }

  async getToken() {
    return 'local-applescript-access';
  }
}

export default new OutlookService();