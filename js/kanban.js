/**
 * VIFUSOFT 3D Operational Hub — Trello-inspired 2D Kanban Board
 * Distinct status colors per column & card (Amber todo, Sky in_progress, Emerald done),
 * compact 3-line cards, smooth HTML5 drag & drop, click-to-edit, and per-column "+ Thêm thẻ".
 */

import {
  AI_ASSIGNEE_LABELS,
  PILLARS,
  PILLAR_MAP,
  isTaskOverdue,
  normalizeVN,
} from './config.js?v=24';

const KANBAN_COLUMNS = [
  { id: 'todo', label: 'Chờ xử lý', icon: 'clock' },
  { id: 'in_progress', label: 'Đang thực hiện', icon: 'loader-circle' },
  { id: 'done', label: 'Hoàn thành', icon: 'check-circle-2' },
];

const SHORT_PRIORITY_LABELS = {
  high: 'Cao',
  medium: 'TB',
  low: 'Thấp',
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatShortDate(iso) {
  if (!iso) return '';
  const raw = String(iso).trim();
  const [datePart, timePart] = raw.split('T');
  const parts = String(datePart || '').slice(0, 10).split('-');
  if (parts.length !== 3) return raw;
  const base = `${parts[2]}/${parts[1]}`;
  if (timePart && timePart.includes(':')) {
    return `${base} ${timePart.slice(0, 5)}`;
  }
  return base;
}

export class KanbanView {
  constructor({ onStatusChange, onEditTask, onDeleteTask, onAddTask, onAskGeminiTask, onViewTaskResult, isTaskRunning, refreshIcons }) {
    this.onStatusChange = onStatusChange;
    this.onEditTask = onEditTask;
    this.onDeleteTask = onDeleteTask;
    this.onAddTask = onAddTask;
    this.onAskGeminiTask = onAskGeminiTask || (() => {});
    this.onViewTaskResult = onViewTaskResult || this.onAskGeminiTask;
    this.isTaskRunning = isTaskRunning || (() => false);
    this.refreshIcons = refreshIcons || (() => {});

    this.columnsEl = document.getElementById('kanban-columns');
    this.summaryEl = document.getElementById('kanban-summary-text');
    this.searchInput = document.getElementById('kanban-search-input');
    this.pillarFilter = document.getElementById('kanban-pillar-filter');
    this.priorityFilter = document.getElementById('kanban-priority-filter');
    this.addBtn = document.getElementById('kanban-add-task-btn');

    this.tasks = [];
    this.draggedTaskId = null;

    this._populatePillarFilter();
    this._bindEvents();
  }

  _populatePillarFilter() {
    const opts = PILLARS.map(
      (p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`
    ).join('');
    this.pillarFilter.innerHTML = `<option value="all">Tất cả 6 trụ cột</option>${opts}`;
  }

  _bindEvents() {
    const rerender = () => this.render(this.tasks);
    let searchTimer = null;
    this.searchInput.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(rerender, 140);
    });
    this.pillarFilter.addEventListener('change', rerender);
    this.priorityFilter.addEventListener('change', rerender);
    this.addBtn.addEventListener('click', () => {
      const selectedPillar = this.pillarFilter.value !== 'all' ? this.pillarFilter.value : PILLARS[0].id;
      this.onAddTask(selectedPillar, 'todo');
    });
  }

  _getFilteredTasks() {
    const q = normalizeVN(this.searchInput.value.trim());
    const pf = this.pillarFilter.value;
    const pr = this.priorityFilter.value;
    return this.tasks.filter((t) => {
      if (pf !== 'all' && t.pillarId !== pf) return false;
      if (pr !== 'all' && t.priority !== pr) return false;
      if (q) {
        const pillarName = PILLAR_MAP[t.pillarId]?.name || '';
        const haystack = normalizeVN(`${t.title} ${t.note || ''} ${pillarName} ${t.id || ''}`);
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }

  render(tasks = []) {
    this.tasks = tasks;
    const filtered = this._getFilteredTasks();
    const doneTotal = this.tasks.filter((t) => t.status === 'done').length;
    this.summaryEl.textContent = `${doneTotal}/${this.tasks.length} hoàn thành`;

    this.columnsEl.innerHTML = KANBAN_COLUMNS.map((col) => {
      const items = filtered.filter((t) => t.status === col.id);
      const cardsHtml = items.length
        ? items.map((t) => this._renderCard(t, col.id)).join('')
        : `<div class="trello-empty">
             <i data-lucide="inbox"></i>
             <span>Kéo thẻ vào đây</span>
           </div>`;

      return `
        <section class="kanban-col glass-panel col-${col.id}" data-column="${col.id}">
          <header class="kanban-col-head">
            <div class="kanban-col-title">
              <span class="col-dot ${col.id}"></span>
              <span>${escapeHtml(col.label)}</span>
            </div>
            <span class="col-count">${items.length}</span>
          </header>
          <div class="kanban-col-body" data-dropzone="${col.id}">
            ${cardsHtml}
          </div>
        </section>
      `;
    }).join('');

    this._bindCardAndDropEvents();
    this.refreshIcons(this.columnsEl);
  }

  _renderCard(task, colId) {
    const pillar = PILLAR_MAP[task.pillarId] || PILLARS[0];
    const overdue = isTaskOverdue(task);
    const pr = task.priority || 'medium';
    const isDone = colId === 'done';
    const shortDate = formatShortDate(task.dueDate);

    return `
      <article
        class="trello-card status-${escapeHtml(colId)} ${overdue ? 'is-overdue' : ''}"
        draggable="true"
        data-task-id="${escapeHtml(task.id)}"
        data-status="${escapeHtml(colId)}"
        title="Nhấn để xem/chỉnh sửa hoặc kéo để đổi cột"
      >
        <div class="trello-card-top">
          <span class="pillar-mini-chip" style="--chip-color:${escapeHtml(pillar.colorHex)}">
            <span class="dot"></span>
            <span>${escapeHtml(pillar.shortName)}</span>
          </span>
          <div class="trello-card-actions">
            <button type="button" class="trello-ico-btn" data-action="edit" data-task-id="${escapeHtml(task.id)}" title="Chỉnh sửa" aria-label="Chỉnh sửa">
              <i data-lucide="pencil"></i>
            </button>
            <button type="button" class="trello-ico-btn is-danger" data-action="delete" data-task-id="${escapeHtml(task.id)}" title="Xóa thẻ" aria-label="Xóa thẻ">
              <i data-lucide="trash-2"></i>
            </button>
          </div>
        </div>

        <h3 class="trello-card-title">${escapeHtml(task.title)}</h3>

        <div class="trello-card-meta">
          <span class="tag-soft tag-priority-${escapeHtml(pr)}">${escapeHtml(SHORT_PRIORITY_LABELS[pr] || pr)}</span>
          ${
            shortDate
              ? `<span class="tag-soft tag-date ${overdue ? 'is-overdue' : ''} ${isDone ? 'is-done-date' : ''}">
                   <i data-lucide="${isDone ? 'check' : 'calendar'}"></i>
                   <span>${escapeHtml(shortDate)}</span>
                 </span>`
              : ''
          }
          ${
            task.aiAssignee && task.aiAssignee !== 'none'
              ? `<button type="button" class="ai-assignee-badge is-${escapeHtml(task.aiAssignee)}" data-action="ai" data-task-id="${escapeHtml(task.id)}" title="${escapeHtml(AI_ASSIGNEE_LABELS[task.aiAssignee] || task.aiAssignee)}">
                   <i data-lucide="${task.aiAssignee === 'gemini' ? 'sparkles' : 'cpu'}"></i>
                   <span>${escapeHtml(AI_ASSIGNEE_LABELS[task.aiAssignee] || task.aiAssignee)}</span>
                 </button>`
              : ''
          }
          ${
            this.isTaskRunning(task.id)
              ? `<button type="button" class="ai-result-chip is-running" data-action="view-result" data-task-id="${escapeHtml(task.id)}" title="Linh Nhi đang phân tích và thực hiện">
                   <i data-lucide="loader-2" class="spin"></i>
                   <span>Đang làm…</span>
                 </button>`
              : task.aiResult
              ? `<button type="button" class="ai-result-chip ${String(task.aiResult).startsWith('[Lỗi tự động xử lý]') ? 'is-error' : 'is-ready'}" data-action="view-result" data-task-id="${escapeHtml(task.id)}" title="Xem kết quả AI">
                   <i data-lucide="${String(task.aiResult).startsWith('[Lỗi tự động xử lý]') ? 'alert-triangle' : 'file-text'}"></i>
                   <span>${String(task.aiResult).startsWith('[Lỗi tự động xử lý]') ? 'Lỗi AI' : 'Xem KQ'}</span>
                 </button>`
              : ''
          }
          ${
            task.note
              ? `<span class="trello-note-ind" title="${escapeHtml(task.note)}">
                   <i data-lucide="align-left"></i>
                 </span>`
              : ''
          }
          <select class="kanban-mobile-status inline-status-select" data-action="move-status" data-task-id="${escapeHtml(task.id)}" aria-label="Chuyển cột công việc">
            ${KANBAN_COLUMNS.map((c) => `<option value="${escapeHtml(c.id)}" ${c.id === colId ? 'selected' : ''}>${escapeHtml(c.label)}</option>`).join('')}
          </select>
        </div>
      </article>
    `;
  }

  _bindCardAndDropEvents() {
    this.columnsEl.querySelectorAll('.trello-card').forEach((card) => {
      card.addEventListener('dragstart', (e) => {
        this.draggedTaskId = card.dataset.taskId;
        this.draggedSourceStatus = card.dataset.status;
        card.classList.add('is-dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', this.draggedTaskId);
      });
      card.addEventListener('dragend', () => {
        card.classList.remove('is-dragging');
        this.draggedTaskId = null;
        this.draggedSourceStatus = null;
        this.columnsEl.querySelectorAll('.kanban-col').forEach((c) => c.classList.remove('is-drag-over'));
      });
      card.addEventListener('click', (e) => {
        if (e.target.closest('button, select, option')) return;
        const task = this.tasks.find((t) => t.id === card.dataset.taskId);
        if (task && (task.aiResult || this.isTaskRunning(task.id))) {
          this.onViewTaskResult(task);
        } else {
          this.onEditTask(card.dataset.taskId);
        }
      });
    });

    this.columnsEl.querySelectorAll('.kanban-col').forEach((colEl) => {
      const targetStatus = colEl.dataset.column;
      colEl.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (targetStatus !== this.draggedSourceStatus) {
          colEl.classList.add('is-drag-over');
        }
      });
      colEl.addEventListener('dragleave', (e) => {
        if (!colEl.contains(e.relatedTarget)) {
          colEl.classList.remove('is-drag-over');
        }
      });
      colEl.addEventListener('drop', (e) => {
        e.preventDefault();
        colEl.classList.remove('is-drag-over');
        const id = this.draggedTaskId || e.dataTransfer.getData('text/plain');
        if (!id || !targetStatus) return;
        const task = this.tasks.find((t) => t.id === id);
        if (task && task.status === targetStatus) return;
        this.onStatusChange(id, targetStatus);
      });
    });

    this.columnsEl.querySelectorAll('[data-action="edit"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onEditTask(btn.dataset.taskId);
      });
    });

    this.columnsEl.querySelectorAll('[data-action="delete"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onDeleteTask(btn.dataset.taskId);
      });
    });

    this.columnsEl.querySelectorAll('[data-action="ai"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const task = this.tasks.find((t) => t.id === btn.dataset.taskId);
        if (task) {
          if (task.aiResult || this.isTaskRunning(task.id)) this.onViewTaskResult(task);
          else if (task.aiAssignee === 'antigravity') this.onEditTask(task.id);
          else this.onAskGeminiTask(task);
        }
      });
    });

    this.columnsEl.querySelectorAll('[data-action="move-status"]').forEach((sel) => {
      sel.addEventListener('click', (e) => e.stopPropagation());
      sel.addEventListener('change', (e) => {
        e.stopPropagation();
        const id = sel.dataset.taskId;
        const nextStatus = sel.value;
        const task = this.tasks.find((t) => t.id === id);
        if (!id || !nextStatus || (task && task.status === nextStatus)) return;
        this.onStatusChange(id, nextStatus);
      });
    });

    this.columnsEl.querySelectorAll('[data-action="view-result"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const task = this.tasks.find((t) => t.id === btn.dataset.taskId);
        if (task) this.onViewTaskResult(task);
      });
    });
  }
}
