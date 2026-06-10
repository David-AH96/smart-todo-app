import React, { createContext, useContext, useReducer, useEffect } from 'react';
import { v4 as uuidv4 } from 'uuid';

const TodoContext = createContext();

const initialState = {
  tasks: JSON.parse(localStorage.getItem('smartTodoTasks')) || [],
  lists: ['My Day', 'Important', 'Planned', 'From Outlook', 'From Webex', 'All Tasks'],
  activeList: 'My Day',
  notifications: [],
  integrationStatus: {
    outlook: false,
    webex: false,
  },
};

function todoReducer(state, action) {
  switch (action.type) {
    case 'ADD_TASK':
      return { ...state, tasks: [...state.tasks, action.payload] };
    case 'UPDATE_TASK':
      return {
        ...state,
        tasks: state.tasks.map((t) =>
          t.id === action.payload.id ? { ...t, ...action.payload } : t
        ),
      };
    case 'DELETE_TASK':
      return {
        ...state,
        tasks: state.tasks.filter((t) => t.id !== action.payload),
      };
    case 'TOGGLE_COMPLETE':
      return {
        ...state,
        tasks: state.tasks.map((t) =>
          t.id === action.payload
            ? {
                ...t,
                completed: !t.completed,
                completedAt: !t.completed ? new Date().toISOString() : null,
              }
            : t
        ),
      };
    case 'SET_ACTIVE_LIST':
      return { ...state, activeList: action.payload };
    case 'BULK_ADD_TASKS':
      return { ...state, tasks: [...state.tasks, ...action.payload] };
    case 'ADD_NOTIFICATION':
      return {
        ...state,
        notifications: [...state.notifications, action.payload],
      };
    case 'DISMISS_NOTIFICATION':
      return {
        ...state,
        notifications: state.notifications.filter(
          (n) => n.id !== action.payload
        ),
      };
    case 'SET_INTEGRATION_STATUS':
      return {
        ...state,
        integrationStatus: {
          ...state.integrationStatus,
          ...action.payload,
        },
      };
    default:
      return state;
  }
}

export function TodoProvider({ children }) {
  const [state, dispatch] = useReducer(todoReducer, initialState);

  // Persist tasks to localStorage
  useEffect(() => {
    localStorage.setItem('smartTodoTasks', JSON.stringify(state.tasks));
  }, [state.tasks]);

  // Check for overdue tasks every minute
  useEffect(() => {
    const interval = setInterval(() => {
      const now = new Date();
      state.tasks.forEach((task) => {
        if (
          task.dueDate &&
          !task.completed &&
          new Date(task.dueDate) < now &&
          !task.overdueNotified
        ) {
          dispatch({
            type: 'ADD_NOTIFICATION',
            payload: {
              id: uuidv4(),
              taskId: task.id,
              message: `⏰ Overdue: "${task.title}"`,
              type: 'overdue',
              timestamp: now.toISOString(),
            },
          });
          dispatch({
            type: 'UPDATE_TASK',
            payload: { id: task.id, overdueNotified: true },
          });
        }
      });
    }, 60000);

    return () => clearInterval(interval);
  }, [state.tasks]);

  const addTask = (task) => {
    const newTask = {
      id: uuidv4(),
      title: task.title,
      description: task.description || '',
      priority: task.priority || 'medium', // low, medium, high, urgent
      dueDate: task.dueDate || null,
      completed: false,
      completedAt: null,
      createdAt: new Date().toISOString(),
      source: task.source || 'manual', // manual, outlook, webex
      list: task.list || 'My Day',
      tags: task.tags || [],
      overdueNotified: false,
      reminder: task.reminder || null,
      emailId: task.emailId || null, // <--- THIS WAS THE MISSING LINK!
    };

    dispatch({ type: 'ADD_TASK', payload: newTask });

    // Browser notification for urgent tasks
    if (newTask.priority === 'urgent') {
      if (Notification.permission === 'granted') {
        new Notification('🔴 Urgent Task Added', {
          body: newTask.title,
          icon: '/favicon.ico',
        });
      }
      dispatch({
        type: 'ADD_NOTIFICATION',
        payload: {
          id: uuidv4(),
          taskId: newTask.id,
          message: `🔴 Urgent: "${newTask.title}" needs attention!`,
          type: 'urgent',
          timestamp: new Date().toISOString(),
        },
      });
    }

    return newTask;
  };

  const value = {
    ...state,
    dispatch,
    addTask,
    toggleComplete: (id) => dispatch({ type: 'TOGGLE_COMPLETE', payload: id }),
    deleteTask: (id) => dispatch({ type: 'DELETE_TASK', payload: id }),
    updateTask: (task) => dispatch({ type: 'UPDATE_TASK', payload: task }),
    setActiveList: (list) =>
      dispatch({ type: 'SET_ACTIVE_LIST', payload: list }),
    dismissNotification: (id) =>
      dispatch({ type: 'DISMISS_NOTIFICATION', payload: id }),
    setIntegrationStatus: (status) =>
      dispatch({ type: 'SET_INTEGRATION_STATUS', payload: status }),
    bulkAddTasks: (tasks) =>
      dispatch({ type: 'BULK_ADD_TASKS', payload: tasks }),
  };

  return <TodoContext.Provider value={value}>{children}</TodoContext.Provider>;
}

export const useTodo = () => useContext(TodoContext);
