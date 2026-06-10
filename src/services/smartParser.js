// ─── Smart Parser: Extracts tasks from emails & messages ───
const URGENCY_KEYWORDS = {
  urgent: ['urgent', 'asap', 'immediately', 'critical', 'emergency', 'p0', 'sev1', 'blocker'],
  high: ['important', 'priority', 'eod', 'end of day', 'today', 'p1', 'sev2', 'deadline'],
  medium: ['soon', 'this week', 'follow up', 'follow-up', 'review', 'check', 'p2'],
  low: ['whenever', 'no rush', 'fyi', 'low priority', 'when you can', 'p3'],
};

const ACTION_PATTERNS = [
  /(?:please|pls|kindly|can you|could you|need you to|you need to)\s+(.+?)(?:\.|$)/gi,
  /(?:action item|todo|to-do|task|action required)[:\s]+(.+?)(?:\.|$)/gi,
  /(?:deadline|due|due by|by)[:\s]+(.+?)(?:\.|$)/gi,
  /(?:don't forget|remember to|make sure|ensure)\s+(.+?)(?:\.|$)/gi,
  /(?:schedule|set up|arrange|book|plan)\s+(.+?)(?:\.|$)/gi,
  /(?:reply to|respond to|get back to|answer)\s+(.+?)(?:\.|$)/gi,
];

const DATE_PATTERNS = {
  today: () => new Date(),
  tomorrow: () => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d;
  },
  'end of day': () => {
    const d = new Date();
    d.setHours(17, 0, 0, 0);
    return d;
  },
  'end of week': () => {
    const d = new Date();
    d.setDate(d.getDate() + (5 - d.getDay()));
    return d;
  },
  'next week': () => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d;
  },
  'next monday': () => {
    const d = new Date();
    d.setDate(d.getDate() + ((1 + 7 - d.getDay()) % 7 || 7));
    return d;
  },
};

export function parseMessageForTasks(text, source = 'manual') {
  const tasks = [];
  const lowerText = text.toLowerCase();

  // Determine priority
  let priority = 'medium';
  for (const [level, keywords] of Object.entries(URGENCY_KEYWORDS)) {
    if (keywords.some((kw) => lowerText.includes(kw))) {
      priority = level;
      break;
    }
  }

  // Extract action items
  ACTION_PATTERNS.forEach((pattern) => {
    let match;
    while ((match = pattern.exec(text)) !== null) {
      const title = match[1].trim();
      if (title.length > 5 && title.length < 200) {
        tasks.push({
          title: title.charAt(0).toUpperCase() + title.slice(1),
          priority,
          source,
          dueDate: extractDate(lowerText),
          tags: extractTags(lowerText),
        });
      }
    }
  });

  // If no patterns matched but text has urgency, create a general task
  if (tasks.length === 0 && priority !== 'medium') {
    tasks.push({
      title: text.substring(0, 100).trim(),
      priority,
      source,
      dueDate: extractDate(lowerText),
      tags: extractTags(lowerText),
    });
  }

  return tasks;
}

function extractDate(text) {
  for (const [keyword, dateFn] of Object.entries(DATE_PATTERNS)) {
    if (text.includes(keyword)) {
      return dateFn().toISOString();
    }
  }
  // Try to match explicit dates like "June 5" or "12/25"
  const dateMatch = text.match(
    /(\d{1,2})\d{1,2}[\/\-]?(\d{2,4})?/
  );
  if (dateMatch) {
    const [, m, d, y] = dateMatch;
    const year = y ? (y.length === 2 ? `20${y}` : y) : new Date().getFullYear();
    return new Date(year, m - 1, d).toISOString();
  }
  return null;
}

function extractTags(text) {
  const tags = [];
  if (text.includes('meeting')) tags.push('meeting');
  if (text.includes('email') || text.includes('mail')) tags.push('email');
  if (text.includes('report')) tags.push('report');
  if (text.includes('review')) tags.push('review');
  if (text.includes('bug') || text.includes('fix')) tags.push('bugfix');
  if (text.includes('client') || text.includes('customer')) tags.push('client');
  return tags;
}

export function calculateSmartPriority(task) {
  let score = 0;

  // Priority weight
  const priorityScores = { urgent: 40, high: 30, medium: 15, low: 5 };
  score += priorityScores[task.priority] || 15;

  // Due date proximity
  if (task.dueDate) {
    const hoursUntilDue =
      (new Date(task.dueDate) - new Date()) / (1000 * 60 * 60);
    if (hoursUntilDue < 0) score += 50; // Overdue
    else if (hoursUntilDue < 4) score += 35;
    else if (hoursUntilDue < 24) score += 25;
    else if (hoursUntilDue < 72) score += 10;
  }

  // Source weight (integrated sources get a slight bump)
  if (task.source === 'outlook') score += 5;
  if (task.source === 'webex') score += 5;

  return Math.min(score, 100);
}