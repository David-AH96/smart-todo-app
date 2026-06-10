import React, { useState } from 'react';
import { useTodo } from '../context/TodoContext';
import { FiPlus, FiCalendar, FiFlag } from 'react-icons/fi';

export default function TaskForm() {
  const { addTask, activeList } = useTodo();
  const [title, setTitle] = useState('');
  const [showDetails, setShowDetails] = useState(false);
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('medium');
  const [dueDate, setDueDate] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!title.trim()) return;

    addTask({
      title: title.trim(),
      description,
      priority,
      dueDate: dueDate ? new Date(dueDate).toISOString() : null,
      source: 'manual',
      list: activeList === 'All Tasks' ? 'My Day' : activeList,
    });

    setTitle('');
    setDescription('');
    setPriority('medium');
    setDueDate('');
    setShowDetails(false);
  };

  const priorityColors = {
    low: '#4CAF50',
    medium: '#2196F3',
    high: '#FF9800',
    urgent: '#F44336',
  };

  return (
    <form className="task-form" onSubmit={handleSubmit}>
      <div className="task-form-main">
        <button type="submit" className="add-btn" aria-label="Add task">
          <FiPlus />
        </button>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Add a task... (e.g., 'Review patch docs by EOD')"
          className="task-input"
          onFocus={() => setShowDetails(true)}
        />
      </div>

      {showDetails && (
        <div className="task-form-details">
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Add notes..."
            className="task-notes"
            rows={2}
          />
          <div className="task-form-actions">
            <div className="form-group">
              <FiCalendar />
              <input
                type="datetime-local"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="date-input"
              />
            </div>
            <div className="form-group">
              <FiFlag style={{ color: priorityColors[priority] }} />
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="priority-select"
              >
                <option value="low">🟢 Low</option>
                <option value="medium">🔵 Medium</option>
                <option value="high">🟠 High</option>
                <option value="urgent">🔴 Urgent</option>
              </select>
            </div>
            <button
              type="button"
              className="cancel-btn"
              onClick={() => setShowDetails(false)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </form>
  );
}