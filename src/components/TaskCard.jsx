import React, { useState } from 'react';
import { useTodo } from '../context/TodoContext';
import { format, formatDistanceToNow, isPast } from 'date-fns';
import {
  FiCheck, FiTrash2, FiEdit3, FiClock, FiMail,
  FiMessageSquare, FiUser, FiChevronDown, FiChevronUp,
} from 'react-icons/fi';
import { calculateSmartPriority } from '../services/smartParser';

const priorityConfig = {
  urgent: { color: '#F44336', bg: '#FFEBEE', label: '🔴 Urgent' },
  high: { color: '#FF9800', bg: '#FFF3E0', label: '🟠 High' },
  medium: { color: '#2196F3', bg: '#E3F2FD', label: '🔵 Medium' },
  low: { color: '#4CAF50', bg: '#E8F5E9', label: '🟢 Low' },
};

const sourceIcons = {
  outlook: <FiMail />,
  webex: <FiMessageSquare />,
  manual: <FiUser />,
};

export default function TaskCard({ task }) {
  const { toggleComplete, deleteTask, updateTask } = useTodo();
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(task.title);

  const config = priorityConfig[task.priority] || priorityConfig.medium;
  const isOverdue = task.dueDate && isPast(new Date(task.dueDate)) && !task.completed;
  const smartScore = calculateSmartPriority(task);

  const handleEditSave = () => {
    if (editTitle.trim()) {
      updateTask({ id: task.id, title: editTitle.trim() });
    }
    setEditing(false);
  };

  return (
    <div
      className={`task-card ${task.completed ? 'completed' : ''} ${isOverdue ? 'overdue' : ''}`}
      style={{ borderLeft: `4px solid ${config.color}` }}
    >
      <div className="task-card-main">
        <button
          className={`check-btn ${task.completed ? 'checked' : ''}`}
          onClick={() => toggleComplete(task.id)}
          style={{
            borderColor: config.color,
            backgroundColor: task.completed ? config.color : 'transparent',
          }}
          aria-label={task.completed ? 'Mark incomplete' : 'Mark complete'}
        >
          {task.completed && <FiCheck />}
        </button>

        <div className="task-content" onClick={() => setExpanded(!expanded)}>
          {editing ? (
            <input
              type="text"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              onBlur={handleEditSave}
              onKeyDown={(e) => e.key === 'Enter' && handleEditSave()}
              className="edit-input"
              autoFocus
              onClick={(e) => e.stopPropagation()}
            />
          ) : (
            <span className="task-title">{task.title}</span>
          )}

          <div className="task-meta">
            <span className="source-badge" title={`Source: ${task.source}`}>
              {sourceIcons[task.source]} {task.source}
            </span>
            {task.dueDate && (
              <span className={`due-badge ${isOverdue ? 'overdue-text' : ''}`}>
                <FiClock />
                {isOverdue
                  ? `Overdue by ${formatDistanceToNow(new Date(task.dueDate))}`
                  : format(new Date(task.dueDate), 'dd MMM, h:mm a')}
              </span>
            )}
            <span
              className="priority-badge"
              style={{ backgroundColor: config.bg, color: config.color }}
            >
              {config.label}
            </span>
            <span className="score-badge" title="Smart Priority Score">
              ⚡ {smartScore}
            </span>
          </div>
        </div>

        <div className="task-actions">
          <button onClick={() => setEditing(!editing)} aria-label="Edit task">
            <FiEdit3 />
          </button>
          <button onClick={() => deleteTask(task.id)} aria-label="Delete task">
            <FiTrash2 />
          </button>
          <button onClick={() => setExpanded(!expanded)} aria-label="Toggle details">
            {expanded ? <FiChevronUp /> : <FiChevronDown />}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="task-details">
          {task.description && <p className="task-desc">{task.description}</p>}
          {task.tags.length > 0 && (
            <div className="task-tags">
              {task.tags.map((tag) => (
                <span key={tag} className="tag">#{tag}</span>
              ))}
            </div>
          )}
          <p className="task-created">
            Created {formatDistanceToNow(new Date(task.createdAt))} ago
          </p>
          {task.completedAt && (
            <p className="task-completed-at">
              ✅ Completed {format(new Date(task.completedAt), 'dd MMM yyyy, h:mm a')}
            </p>
          )}
        </div>
      )}
    </div>
  );
}