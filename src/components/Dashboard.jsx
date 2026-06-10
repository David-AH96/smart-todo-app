import React, { useMemo } from 'react';
import { useTodo } from '../context/TodoContext';
import {
  PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis,
  CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  LineChart, Line, AreaChart, Area,
} from 'recharts';
import { format, subDays, startOfDay, isAfter, isBefore } from 'date-fns';

const COLORS = {
  urgent: '#F44336',
  high: '#FF9800',
  medium: '#2196F3',
  low: '#4CAF50',
  completed: '#66BB6A',
  overdue: '#EF5350',
  pending: '#42A5F5',
  outlook: '#0078D4',
  webex: '#00BCF2',
  manual: '#9E9E9E',
};

export default function Dashboard() {
  const { tasks } = useTodo();

  const stats = useMemo(() => {
    const total = tasks.length;
    const completed = tasks.filter((t) => t.completed).length;
    const overdue = tasks.filter(
      (t) => !t.completed && t.dueDate && isBefore(new Date(t.dueDate), new Date())
    ).length;
    const pending = total - completed;
    const urgent = tasks.filter(
      (t) => !t.completed && t.priority === 'urgent'
    ).length;

    return {
      total,
      completed,
      overdue,
      pending,
      urgent,
      completionRate: total > 0 ? ((completed / total) * 100).toFixed(1) : 0,
    };
  }, [tasks]);

  // Priority distribution
  const priorityData = useMemo(() => {
    const counts = { urgent: 0, high: 0, medium: 0, low: 0 };
    tasks
      .filter((t) => !t.completed)
      .forEach((t) => {
        counts[t.priority] = (counts[t.priority] || 0) + 1;
      });
    return Object.entries(counts).map(([name, value]) => ({
      name: name.charAt(0).toUpperCase() + name.slice(1),
      value,
      color: COLORS[name],
    }));
  }, [tasks]);

  // Source distribution
  const sourceData = useMemo(() => {
    const counts = { outlook: 0, webex: 0, manual: 0 };
    tasks.forEach((t) => {
      counts[t.source] = (counts[t.source] || 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({
      name: name.charAt(0).toUpperCase() + name.slice(1),
      value,
      color: COLORS[name],
    }));
  }, [tasks]);

  // Completion trend (last 7 days)
  const trendData = useMemo(() => {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const day = startOfDay(subDays(new Date(), i));
      const dayStr = format(day, 'EEE');
      const nextDay = startOfDay(subDays(new Date(), i - 1));

      const created = tasks.filter((t) => {
        const d = new Date(t.createdAt);
        return isAfter(d, day) && isBefore(d, nextDay);
      }).length;

      const done = tasks.filter((t) => {
        if (!t.completedAt) return false;
        const d = new Date(t.completedAt);
        return isAfter(d, day) && isBefore(d, nextDay);
      }).length;

      days.push({ name: dayStr, Created: created, Completed: done });
    }
    return days;
  }, [tasks]);

  // Efficiency score
  const efficiencyScore = useMemo(() => {
    if (tasks.length === 0) return 0;
    const completionWeight = (stats.completed / Math.max(stats.total, 1)) * 40;
    const overdueWeight = Math.max(0, 30 - (stats.overdue / Math.max(stats.total, 1)) * 30);
    const urgentWeight = stats.urgent === 0 ? 30 : Math.max(0, 30 - stats.urgent * 5);
    return Math.min(100, Math.round(completionWeight + overdueWeight + urgentWeight));
  }, [stats, tasks.length]);

  const getScoreEmoji = (score) => {
    if (score >= 80) return '🏆';
    if (score >= 60) return '👍';
    if (score >= 40) return '⚠️';
    return '🔥';
  };

  return (
    <div className="dashboard">
      <header className="dashboard-header">
        <h1>📊 Productivity Dashboard</h1>
        <p className="dashboard-subtitle">Track your task efficiency and habits</p>
      </header>

      {/* KPI Cards */}
      <div className="kpi-grid">
        <div className="kpi-card score-card">
          <span className="kpi-emoji">{getScoreEmoji(efficiencyScore)}</span>
          <div className="kpi-value">{efficiencyScore}%</div>
          <div className="kpi-label">Efficiency Score</div>
          <div className="progress-bar">
            <div
              className="progress-fill"
              style={{
                width: `${efficiencyScore}%`,
                backgroundColor:
                  efficiencyScore >= 70
                    ? COLORS.completed
                    : efficiencyScore >= 40
                    ? COLORS.high
                    : COLORS.urgent,
              }}
            />
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-value">{stats.total}</div>
          <div className="kpi-label">Total Tasks</div>
        </div>
        <div className="kpi-card success">
          <div className="kpi-value">{stats.completed}</div>
          <div className="kpi-label">Completed</div>
          <div className="kpi-sub">{stats.completionRate}% rate</div>
        </div>
        <div className="kpi-card warning">
          <div className="kpi-value">{stats.overdue}</div>
          <div className="kpi-label">Overdue</div>
        </div>
        <div className="kpi-card danger">
          <div className="kpi-value">{stats.urgent}</div>
          <div className="kpi-label">Urgent Pending</div>
        </div>
      </div>

      {/* Charts */}
      <div className="charts-grid">
        {/* Completion Trend */}
        <div className="chart-card wide">
          <h3>📈 7-Day Activity Trend</h3>
          <ResponsiveContainer width="100%" height={250}>
            <AreaChart data={trendData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Area
                type="monotone"
                dataKey="Created"
                stackId="1"
                stroke="#42A5F5"
                fill="#E3F2FD"
              />
              <Area
                type="monotone"
                dataKey="Completed"
                stackId="2"
                stroke="#66BB6A"
                fill="#E8F5E9"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Priority Distribution */}
        <div className="chart-card">
          <h3>🎯 Active Tasks by Priority</h3>
          <ResponsiveContainer width="100%" height={250}>
            <PieChart>
              <Pie
                data={priorityData}
                cx="50%"
                cy="50%"
                innerRadius={50}
                outerRadius={90}
                paddingAngle={5}
                dataKey="value"
                label={({ name, value }) => `${name}: ${value}`}
              >
                {priorityData.map((entry, i) => (
                  <Cell key={i} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>

        {/* Source Distribution */}
        <div className="chart-card">
          <h3>📥 Tasks by Source</h3>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={sourceData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip />
              <Bar dataKey="value" radius={[8, 8, 0, 0]}>
                {sourceData.map((entry, i) => (
                  <Cell key={i} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Insights */}
      <div className="insights-card">
        <h3>💡 Smart Insights</h3>
        <ul className="insights-list">
          {stats.overdue > 0 && (
            <li className="insight danger">
              You have <strong>{stats.overdue} overdue</strong> task
              {stats.overdue > 1 && 's'}. Consider re-prioritising or rescheduling.
            </li>
          )}
          {stats.completionRate >= 70 && (
            <li className="insight success">
              Great work! Your completion rate is <strong>{stats.completionRate}%</strong>. Keep it up! 🎉
            </li>
          )}
          {stats.completionRate < 40 && stats.total > 5 && (
            <li className="insight warning">
              Your completion rate is <strong>{stats.completionRate}%</strong>. Try breaking larger
              tasks into smaller, actionable items.
            </li>
          )}
          {stats.urgent > 3 && (
            <li className="insight danger">
              You have <strong>{stats.urgent} urgent</strong> tasks. Focus on these first to reduce
              stress.
            </li>
          )}
          {stats.total === 0 && (
            <li className="insight info">
              No tasks yet! Add tasks manually or import from Outlook/Webex to get started.
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}