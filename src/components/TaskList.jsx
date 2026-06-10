import React, { useState, useMemo } from 'react';
import { useTodo } from '../context/TodoContext';
import TaskCard from './TaskCard';
import TaskForm from './TaskForm';
import { calculateSmartPriority } from '../services/smartParser';
import { FiFilter, FiArrowUp, FiArrowDown } from 'react-icons/fi';

export default function TaskList() {
  const { tasks, activeList } = useTodo();
  const [sortBy, setSortBy] = useState('smart'); // smart, priority, dueDate, created
  const [filterCompleted, setFilterCompleted] = useState('active'); // active, completed, all
  const [searchQuery, setSearchQuery] = useState('');

  const filteredTasks = useMemo(() => {
    let filtered = tasks;

    // Filter by list
    if (activeList === 'All Tasks') {
      // show all
    } else if (activeList === 'Important') {
      filtered = filtered.filter(
        (t) => t.priority === 'urgent' || t.priority === 'high'
      );
    } else if (activeList === 'My Day') {
      const today = new Date().toDateString();
      filtered = filtered.filter(
        (t) =>
          new Date(t.createdAt).toDateString() === today ||
          (t.dueDate && new Date(t.dueDate).toDateString() === today)
      );
    } else if (activeList === 'Planned') {
      filtered = filtered.filter((t) => t.dueDate);
    } else {
      filtered = filtered.filter((t) => t.list === activeList);
    }

    // Filter by completion
    if (filterCompleted === 'active') {
      filtered = filtered.filter((t) => !t.completed);
    } else if (filterCompleted === 'completed') {
      filtered = filtered.filter((t) => t.completed);
    }

    // Search filter
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.tags.some((tag) => tag.includes(q))
      );
    }

    // Sorting
    filtered.sort((a, b) => {
      switch (sortBy) {
        case 'smart':
          return calculateSmartPriority(b) - calculateSmartPriority(a);
        case 'priority': {
          const order = { urgent: 4, high: 3, medium: 2, low: 1 };
          return (order[b.priority] || 0) - (order[a.priority] || 0);
        }
        case 'dueDate':
          if (!a.dueDate) return 1;
          if (!b.dueDate) return -1;
          return new Date(a.dueDate) - new Date(b.dueDate);
        case 'created':
          return new Date(b.createdAt) - new Date(a.createdAt);
        default:
          return 0;
      }
    });

    return filtered;
  }, [tasks, activeList, filterCompleted, searchQuery, sortBy]);

  const listEmojis = {
    'My Day': '☀️',
    Important: '⭐',
    Planned: '📅',
    'From Outlook': '📧',
    'From Webex': '💬',
    'All Tasks': '📋',
  };

  return (
    <div className="task-list-container">
      <header className="list-header">
        <h1>
          {listEmojis[activeList] || '📋'} {activeList}
        </h1>
        <div className="list-controls">
          <input
            type="text"
            placeholder="🔍 Search tasks..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="search-input"
          />
          <div className="filter-group">
            <FiFilter />
            <select
              value={filterCompleted}
              onChange={(e) => setFilterCompleted(e.target.value)}
            >
              <option value="active">Active</option>
              <option value="completed">Completed</option>
              <option value="all">All</option>
            </select>
          </div>
          <div className="sort-group">
            {sortBy === 'smart' ? <FiArrowUp /> : <FiArrowDown />}
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              <option value="smart">⚡ Smart Sort</option>
              <option value="priority">Priority</option>
              <option value="dueDate">Due Date</option>
              <option value="created">Newest</option>
            </select>
          </div>
        </div>
      </header>

      <TaskForm />

      <div className="task-list">
        {filteredTasks.length === 0 ? (
          <div className="empty-state">
            <span className="empty-icon">🎉</span>
            <h3>All clear!</h3>
            <p>No tasks here. Add one above or import from Outlook/Webex.</p>
          </div>
        ) : (
          filteredTasks.map((task) => <TaskCard key={task.id} task={task} />)
        )}
      </div>

      <div className="list-footer">
        <span>
          {filteredTasks.length} task{filteredTasks.length !== 1 && 's'}
        </span>
      </div>
    </div>
  );
}