/* ============================================================
   TASKLY — script.js
   Vanilla JS To-Do App with LocalStorage persistence
   Architecture: State → Render → Events
   ============================================================ */

/* ── 1. STATE ────────────────────────────────────────────── */

/**
 * Application state object.
 * Single source of truth — never mutate DOM directly without updating state first.
 * @type {{ tasks: Task[], filter: 'all'|'active'|'completed' }}
 *
 * @typedef {{ id: string, text: string, completed: boolean, createdAt: number }} Task
 */
const state = {
  tasks:  loadTasks(),   // Array<Task>
  filter: 'all',         // current filter tab
};

/* ── 2. PERSISTENCE (LocalStorage) ──────────────────────── */

/** Load tasks from LocalStorage (returns empty array if nothing saved) */
function loadTasks() {
  try {
    return JSON.parse(localStorage.getItem('taskly_tasks')) || [];
  } catch {
    return [];
  }
}

/** Persist current tasks array to LocalStorage */
function saveTasks() {
  localStorage.setItem('taskly_tasks', JSON.stringify(state.tasks));
}

/* ── 3. TASK CRUD ────────────────────────────────────────── */

/**
 * Add a new task.
 * @param {string} text - Trimmed task title
 */
function addTask(text) {
  const task = {
    id:        crypto.randomUUID(),   // unique ID
    text:      text.trim(),
    completed: false,
    createdAt: Date.now(),
  };
  state.tasks.unshift(task);          // newest on top
  saveTasks();
  render();
}

/**
 * Toggle a task's completed status.
 * @param {string} id
 */
function toggleTask(id) {
  const task = state.tasks.find(t => t.id === id);
  if (task) {
    task.completed = !task.completed;
    saveTasks();
    render();
  }
}

/**
 * Delete a task with an exit animation.
 * @param {string} id
 * @param {HTMLElement} itemEl - The list item element to animate out
 */
function deleteTask(id, itemEl) {
  itemEl.classList.add('removing');
  // Wait for CSS animation to finish before removing from DOM + state
  itemEl.addEventListener('animationend', () => {
    state.tasks = state.tasks.filter(t => t.id !== id);
    saveTasks();
    render();
  }, { once: true });
}

/**
 * Update a task's text.
 * @param {string} id
 * @param {string} newText
 */
function updateTask(id, newText) {
  const trimmed = newText.trim();
  if (!trimmed) return;               // don't allow blank tasks
  const task = state.tasks.find(t => t.id === id);
  if (task) {
    task.text = trimmed;
    saveTasks();
    render();
  }
}

/** Remove all completed tasks */
function clearCompleted() {
  state.tasks = state.tasks.filter(t => !t.completed);
  saveTasks();
  render();
}

/* ── 4. FILTERING ────────────────────────────────────────── */

/**
 * Return the tasks that match the active filter.
 * @returns {Task[]}
 */
function getFilteredTasks() {
  switch (state.filter) {
    case 'active':    return state.tasks.filter(t => !t.completed);
    case 'completed': return state.tasks.filter(t =>  t.completed);
    default:          return state.tasks;
  }
}

/* ── 5. RENDER ───────────────────────────────────────────── */

/**
 * Main render function — rebuilds the task list and updates all UI.
 * Called after every state mutation.
 */
function render() {
  const filtered = getFilteredTasks();

  renderTaskList(filtered);
  renderEmptyState(filtered);
  renderFooter();
  renderProgressRing();
  renderFilterButtons();
}

/**
 * Build task list items and inject into the DOM.
 * @param {Task[]} tasks
 */
function renderTaskList(tasks) {
  const list = document.getElementById('taskList');

  // Preserve editing state: if an input is open, track its task id
  const activeEditId = list.querySelector('.task-edit-input[style*="display: block"]')?.dataset.id;

  list.innerHTML = '';              // clear previous items

  tasks.forEach(task => {
    const li = createTaskElement(task, task.id === activeEditId);
    list.appendChild(li);
  });
}

/**
 * Create a single task <li> element.
 * @param {Task}    task
 * @param {boolean} isEditing - whether to show edit mode immediately
 * @returns {HTMLLIElement}
 */
function createTaskElement(task, isEditing = false) {
  const li = document.createElement('li');
  li.className = `task-item${task.completed ? ' completed' : ''}`;
  li.dataset.id = task.id;

  /* --- Checkbox --- */
  const checkbox = document.createElement('input');
  checkbox.type      = 'checkbox';
  checkbox.className = 'task-check';
  checkbox.checked   = task.completed;
  checkbox.setAttribute('aria-label', `Mark "${task.text}" as ${task.completed ? 'incomplete' : 'complete'}`);
  checkbox.addEventListener('change', () => toggleTask(task.id));

  /* --- Label (display mode) --- */
  const label = document.createElement('span');
  label.className = 'task-label';
  label.textContent = task.text;
  // Double-click to enter edit mode
  label.addEventListener('dblclick', () => enterEditMode(li, task));
  // Single click on label toggles too (convenience)
  label.setAttribute('title', 'Double-click to edit');

  /* --- Edit input (hidden by default) --- */
  const editInput = document.createElement('input');
  editInput.type      = 'text';
  editInput.className = 'task-edit-input';
  editInput.value     = task.text;
  editInput.maxLength = 200;
  editInput.dataset.id = task.id;
  editInput.setAttribute('aria-label', 'Edit task');

  // Confirm edit on Enter or blur; cancel on Escape
  editInput.addEventListener('keydown', e => {
    if (e.key === 'Enter')  confirmEdit(task.id, editInput.value);
    if (e.key === 'Escape') cancelEdit(li, label, editInput);
  });
  editInput.addEventListener('blur', () => {
    // Small delay so a click on delete doesn't double-fire
    setTimeout(() => confirmEdit(task.id, editInput.value), 120);
  });

  /* --- Action buttons --- */
  const actions = document.createElement('div');
  actions.className = 'task-actions';

  // Edit button
  const editBtn = document.createElement('button');
  editBtn.className = 'icon-btn edit-btn';
  editBtn.setAttribute('aria-label', `Edit task: ${task.text}`);
  editBtn.innerHTML = `
    <svg width="15" height="15" viewBox="0 0 15 15" fill="none" aria-hidden="true">
      <path d="M10.5 1.5l3 3-9 9H1.5v-3l9-9z" stroke="currentColor" stroke-width="1.5"
            stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`;
  editBtn.addEventListener('click', () => enterEditMode(li, task));

  // Delete button
  const deleteBtn = document.createElement('button');
  deleteBtn.className = 'icon-btn delete-btn';
  deleteBtn.setAttribute('aria-label', `Delete task: ${task.text}`);
  deleteBtn.innerHTML = `
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path d="M1 1l12 12M13 1L1 13" stroke="currentColor" stroke-width="2"
            stroke-linecap="round"/>
    </svg>`;
  deleteBtn.addEventListener('click', () => deleteTask(task.id, li));

  actions.append(editBtn, deleteBtn);

  /* --- Assemble --- */
  li.append(checkbox, label, editInput, actions);

  // Restore editing state after re-render
  if (isEditing) {
    enterEditMode(li, task);
  }

  return li;
}

/* ── 6. EDIT MODE HELPERS ────────────────────────────────── */

/**
 * Switch a task item into edit mode.
 * @param {HTMLLIElement} li
 * @param {Task}          task
 */
function enterEditMode(li, task) {
  const label     = li.querySelector('.task-label');
  const editInput = li.querySelector('.task-edit-input');

  label.style.display     = 'none';
  editInput.style.display = 'block';
  editInput.focus();
  // Place cursor at end of text
  editInput.setSelectionRange(editInput.value.length, editInput.value.length);
}

/**
 * Confirm and save the edited text.
 * @param {string} id
 * @param {string} value
 */
function confirmEdit(id, value) {
  if (value.trim()) {
    updateTask(id, value);
  } else {
    render(); // cancel if blank
  }
}

/**
 * Cancel edit, restoring the label.
 * @param {HTMLLIElement} li
 * @param {HTMLElement}   label
 * @param {HTMLInputElement} editInput
 */
function cancelEdit(li, label, editInput) {
  editInput.style.display = 'none';
  label.style.display     = '';
}

/* ── 7. UI UPDATERS ──────────────────────────────────────── */

/**
 * Show or hide the empty state message.
 * @param {Task[]} filtered
 */
function renderEmptyState(filtered) {
  const emptyState = document.getElementById('emptyState');
  const emptyTitle = document.getElementById('emptyTitle');
  const emptySub   = document.getElementById('emptySub');

  if (filtered.length === 0) {
    // Tailor the message to the active filter
    if (state.tasks.length === 0) {
      emptyTitle.textContent = 'No tasks yet';
      emptySub.textContent   = 'Add your first task above to get started.';
    } else if (state.filter === 'active') {
      emptyTitle.textContent = 'All caught up!';
      emptySub.textContent   = 'You have no active tasks. Great job!';
    } else if (state.filter === 'completed') {
      emptyTitle.textContent = 'Nothing completed yet';
      emptySub.textContent   = 'Complete a task and it will appear here.';
    }
    emptyState.hidden = false;
  } else {
    emptyState.hidden = true;
  }
}

/** Update footer task count and show/hide Clear Completed button. */
function renderFooter() {
  const activeCount = state.tasks.filter(t => !t.completed).length;
  const hasCompleted = state.tasks.some(t => t.completed);

  document.getElementById('footerCount').textContent =
    `${activeCount} task${activeCount !== 1 ? 's' : ''} left`;

  document.getElementById('clearBtn').style.visibility =
    hasCompleted ? 'visible' : 'hidden';
}

/**
 * Animate the radial progress ring based on completion %.
 * Ring turns green when 100% done.
 */
function renderProgressRing() {
  const total     = state.tasks.length;
  const completed = state.tasks.filter(t => t.completed).length;
  const pct       = total === 0 ? 0 : completed / total;

  const ringFill  = document.getElementById('ringFill');
  const ringCount = document.getElementById('ringCount');
  const activeCount = total - completed;

  // Dashoffset: 0 = full circle, CIRC = empty circle
  const CIRC = 144.513;
  ringFill.style.strokeDashoffset = CIRC - pct * CIRC;

  // Turn ring green at 100%
  ringFill.style.stroke = (pct === 1 && total > 0)
    ? 'var(--clr-success)'
    : 'var(--clr-accent)';

  ringCount.textContent = activeCount;
}

/** Sync active class on filter buttons. */
function renderFilterButtons() {
  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.filter === state.filter);
  });
}

/* ── 8. EVENT LISTENERS ──────────────────────────────────── */

document.addEventListener('DOMContentLoaded', () => {

  /* --- Add task button click --- */
  document.getElementById('addBtn').addEventListener('click', handleAdd);

  /* --- Add task on Enter key --- */
  document.getElementById('taskInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') handleAdd();
  });

  /**
   * Shared add-task handler.
   * Validates input, calls addTask(), then clears + refocuses input.
   */
  function handleAdd() {
    const input = document.getElementById('taskInput');
    const text  = input.value.trim();
    if (!text) {
      // Briefly shake the input to signal "required"
      input.classList.add('shake');
      input.addEventListener('animationend', () => input.classList.remove('shake'), { once: true });
      return;
    }
    addTask(text);
    input.value = '';
    input.focus();
  }

  /* --- Filter buttons --- */
  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.filter = btn.dataset.filter;
      render();
    });
  });

  /* --- Clear completed --- */
  document.getElementById('clearBtn').addEventListener('click', clearCompleted);

  /* --- Initial render --- */
  render();
});