/**
 * VIFUSOFT 3D Operational Hub — UI Controllers
 * Manages Login Gate, Header, 2D Projected Badges, Right Detail Drawer with specialized pillar metrics,
 * Settings Modal, Task Modal, Custom Glass Confirm Modal, and Toasts.
 */

import {
  AI_ASSIGNEE_LABELS,
  PILLARS,
  PILLAR_MAP,
  PRIORITY_LABELS,
  STATUS_LABELS,
  formatCurrencyVND,
  formatDateVN,
  formatNumber,
  isTaskOverdue,
} from './config.js?v=25';
import { buildStyledDocHtml, downloadBlob, renderRichBotContent } from './chatRenderer.js?v=25';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function refreshIcons(root = document) {
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons({ root });
  }
}

export function setButtonLoading(btn, loading, loadingLabel = 'Đang xử lý…') {
  if (!btn) return;
  if (loading) {
    if (!btn.dataset.originalHtml) {
      btn.dataset.originalHtml = btn.innerHTML;
    }
    btn.disabled = true;
    btn.innerHTML = `<i data-lucide="loader-2" class="spin"></i><span>${escapeHtml(loadingLabel)}</span>`;
    refreshIcons(btn);
  } else {
    btn.disabled = false;
    if (btn.dataset.originalHtml) {
      btn.innerHTML = btn.dataset.originalHtml;
      delete btn.dataset.originalHtml;
      refreshIcons(btn);
    }
  }
}

export function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const iconName = type === 'success' ? 'check-circle-2' : type === 'error' ? 'alert-circle' : 'info';
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<i data-lucide="${iconName}"></i><span>${escapeHtml(message)}</span>`;
  container.appendChild(toast);
  refreshIcons(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(8px)';
    toast.style.transition = 'opacity 200ms, transform 200ms';
    setTimeout(() => toast.remove(), 220);
  }, 3200);
}

/**
 * Create and manage 2D projected badges anchored to the 6 3D pillar nodes
 */
export class BadgeOverlay {
  constructor(layerEl, { onClickBadge, onClickHQ }) {
    this.layerEl = layerEl;
    this.onClickBadge = onClickBadge;
    this.onClickHQ = onClickHQ || (() => {});
    this.badgeEls = new Map();
    this.lastBadgeState = new Map();
    this.hqEl = null;
    this._buildBadges();
  }

  _buildBadges() {
    this.layerEl.innerHTML = '';
    for (const pillar of PILLARS) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'pillar-badge xianxia-badge';
      el.style.setProperty('--pillar-accent', pillar.colorHex);
      el.dataset.pillarId = pillar.id;
      el.innerHTML = `
        <span class="xianxia-badge-top">
          <i data-lucide="${escapeHtml(pillar.icon)}"></i>
          <span class="pillar-badge-name">${escapeHtml(pillar.shortName)}</span>
        </span>
        <span class="xianxia-badge-bottom">
          <span class="pillar-badge-ratio" data-role="ratio">0/0 Việc</span>
          <span class="pillar-badge-alert hidden" data-role="alert" title="Có công việc trễ hạn"></span>
        </span>
      `;
      el.addEventListener('click', () => this.onClickBadge(pillar.id));
      this.layerEl.appendChild(el);
      this.badgeEls.set(pillar.id, el);
    }

    // Central HQ text now wraps directly on the 3D transparent hollow cylinder
    this.hqEl = null;

    refreshIcons(this.layerEl);
  }

  updateStats(tasks = []) {
    for (const pillar of PILLARS) {
      const el = this.badgeEls.get(pillar.id);
      if (!el) continue;
      const group = tasks.filter((t) => t.pillarId === pillar.id);
      const done = group.filter((t) => t.status === 'done').length;
      const hasOverdue = group.some(isTaskOverdue);
      const ratioEl = el.querySelector('[data-role="ratio"]');
      const alertEl = el.querySelector('[data-role="alert"]');
      ratioEl.textContent = `${done}/${group.length} Việc`;
      alertEl.classList.toggle('hidden', !hasOverdue);
    }
  }

  updatePositions(projected = [], hqPos = null) {
    for (const item of projected) {
      const el = this.badgeEls.get(item.id);
      if (!el) continue;
      const prev = this.lastBadgeState.get(item.id);
      if (!item.visible) {
        if (!prev || prev.visible) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          this.lastBadgeState.set(item.id, { visible: false });
        }
        continue;
      }
      const rx = Math.round(item.x * 2) / 2;
      const ry = Math.round(item.y * 2) / 2;
      const hov = Boolean(item.hovered);
      const sel = Boolean(item.selected);
      if (
        prev &&
        prev.visible &&
        Math.abs(prev.x - rx) < 0.35 &&
        Math.abs(prev.y - ry) < 0.35 &&
        prev.hovered === hov &&
        prev.selected === sel
      ) {
        continue;
      }
      el.style.opacity = '1';
      el.style.pointerEvents = 'auto';
      el.style.transform = `translate3d(${rx}px, ${ry}px, 0) translate(-50%, -100%)`;
      if (!prev || prev.hovered !== hov) el.classList.toggle('is-hovered', hov);
      if (!prev || prev.selected !== sel) el.classList.toggle('is-selected', sel);
      this.lastBadgeState.set(item.id, { visible: true, x: rx, y: ry, hovered: hov, selected: sel });
    }

    if (this.hqEl && hqPos) {
      if (!hqPos.visible) {
        this.hqEl.style.opacity = '0';
        this.hqEl.style.pointerEvents = 'none';
      } else {
        this.hqEl.style.opacity = '1';
        this.hqEl.style.pointerEvents = 'auto';
        this.hqEl.style.transform = `translate3d(${hqPos.x.toFixed(1)}px, ${hqPos.y.toFixed(1)}px, 0) translate(-50%, 0)`;
      }
    }
  }

  setVisible(visible) {
    this.layerEl.classList.toggle('hidden', !visible);
  }
}

export function buildMorningBriefing(dashboard) {
  const tasks = dashboard?.tasks || [];
  const m = dashboard?.metrics || {};
  const total = tasks.length;
  const done = tasks.filter((t) => t.status === 'done').length;
  const overdue = tasks.filter(isTaskOverdue);
  const s = m.sales_orders || {};
  const l = m.license_center || {};
  const c = m.cskh_chatbot || {};
  const md = m.media_hub || {};
  const target = Number(s.monthlyRevenueTarget) || 80000000;
  const revPct = Math.round(((Number(s.revenueMonth) || 0) / target) * 100);
  const totalViews = (Number(md.youtubeViews) || 0) + (Number(md.facebookViews) || 0) + (Number(md.tiktokViews) || 0);
  const today = new Date().toLocaleDateString('vi-VN');

  const lines = [
    `BÁO CÁO ĐẦU NGÀY VIFUSOFT — ${today}`,
    `──────────────────────────────`,
    `• Tiến độ công việc: ${done}/${total} hoàn thành (${total ? Math.round((done / total) * 100) : 0}%)`,
    `• Việc trễ hạn: ${overdue.length}`,
    `• Doanh thu tháng: ${formatCurrencyVND(s.revenueMonth || 0)} (${revPct}% mục tiêu)`,
    `• Đơn chờ xác nhận: ${formatNumber(s.pendingOrders || 0)} | Ticket CSKH: ${formatNumber(c.adminTickets || 0)}`,
    `• Bản quyền: ${formatNumber(l.expiringSoon || 0)} key sắp hết hạn | ${formatNumber(l.activationErrors || 0)} lỗi kích hoạt`,
    `• Media views đa kênh: ${formatNumber(totalViews)}`,
  ];

  if (overdue.length > 0) {
    lines.push('', 'ƯU TIÊN XỬ LÝ NGAY:');
    overdue.slice(0, 3).forEach((t, i) => {
      lines.push(`${i + 1}. [${t.id}] ${t.title} (Hạn: ${formatDateVN(t.dueDate)})`);
    });
  }
  return lines.join('\n');
}

export function renderSparklineCard(title, values = [], unit = '', colorHex = '#0284c7', rangeLabel = '7 ngày gần nhất') {
  if (!Array.isArray(values) || values.length < 2) return '';
  const nums = values.map((v) => Number(v) || 0);
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  const span = max - min || 1;
  const w = 320;
  const h = 60;
  const padX = 6;
  const padY = 8;

  const pts = nums.map((val, idx) => {
    const x = padX + (idx / (nums.length - 1)) * (w - padX * 2);
    const y = h - padY - ((val - min) / span) * (h - padY * 2);
    return [x, y];
  });

  const linePath = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${pts[pts.length - 1][0].toFixed(1)},${(h - 2).toFixed(1)} L${pts[0][0].toFixed(1)},${(h - 2).toFixed(1)} Z`;
  const last = nums[nums.length - 1];
  const first = nums[0];
  const deltaPct = first > 0 ? (((last - first) / first) * 100).toFixed(1) : '0.0';
  const sign = Number(deltaPct) >= 0 ? '+' : '';
  const gradId = `spg-${title.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12)}-${nums.length}`;
  const lastPt = pts[pts.length - 1];

  return `
    <div class="sparkline-card">
      <div class="sparkline-head">
        <span class="sparkline-title"><i data-lucide="trending-up"></i>${escapeHtml(title)}</span>
        <span class="sparkline-delta">${sign}${deltaPct}%</span>
      </div>
      <svg class="sparkline-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-label="${escapeHtml(title)}">
        <defs>
          <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${colorHex}" stop-opacity="0.34" />
            <stop offset="100%" stop-color="${colorHex}" stop-opacity="0.02" />
          </linearGradient>
        </defs>
        <path d="${areaPath}" fill="url(#${gradId})" />
        <path d="${linePath}" fill="none" stroke="${colorHex}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
        <circle cx="${lastPt[0].toFixed(1)}" cy="${lastPt[1].toFixed(1)}" r="3.6" fill="${colorHex}" stroke="#ffffff" stroke-width="1.5" />
      </svg>
      <div class="sparkline-foot">
        <span>${escapeHtml(rangeLabel)}</span>
        <span>Hiện tại: ${formatNumber(last)}${escapeHtml(unit)}</span>
      </div>
    </div>
  `;
}

export function updateOverviewHud(dashboardOrTasks = [], theme = 'light', onFocusTask = null) {
  const isDashboard = dashboardOrTasks && !Array.isArray(dashboardOrTasks) && Array.isArray(dashboardOrTasks.tasks);
  const tasks = isDashboard ? dashboardOrTasks.tasks : Array.isArray(dashboardOrTasks) ? dashboardOrTasks : [];

  const total = tasks.length;
  const done = tasks.filter((t) => t.status === 'done').length;
  const overdue = tasks.filter(isTaskOverdue).length;
  const remaining = Math.max(0, total - done - overdue);
  const pct = total ? Math.round((done / total) * 100) : 0;

  const donutWrapEl = document.getElementById('hud-donut-wrap');
  const focusListEl = document.getElementById('hud-focus-list');
  const themeLbl = document.getElementById('hud-theme-label');
  const themeIcon = document.getElementById('hud-theme-icon');

  if (donutWrapEl) {
    const r = 42;
    const circ = 2 * Math.PI * r;
    const doneLen = total ? (done / total) * circ : 0;
    const overLen = total ? (overdue / total) * circ : 0;
    const remLen = total ? (remaining / total) * circ : 0;
    const trackCol = theme === 'dark' ? 'rgba(148, 210, 255, 0.14)' : 'rgba(8, 28, 56, 0.1)';
    const doneCol = '#10b981';
    const overCol = '#f43f5e';
    const remCol = '#38bdf8';

    donutWrapEl.innerHTML = `
      <div class="hud-donut-box">
        <svg class="hud-donut-svg" viewBox="0 0 100 100" aria-label="Biểu đồ tiến độ công việc ${pct}%">
          <circle cx="50" cy="50" r="${r}" fill="none" stroke="${trackCol}" stroke-width="11" />
          ${doneLen > 0 ? `<circle cx="50" cy="50" r="${r}" fill="none" stroke="${doneCol}" stroke-width="11" stroke-dasharray="${doneLen.toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="0" stroke-linecap="butt" />` : ''}
          ${overLen > 0 ? `<circle cx="50" cy="50" r="${r}" fill="none" stroke="${overCol}" stroke-width="11" stroke-dasharray="${overLen.toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="${(-doneLen).toFixed(2)}" stroke-linecap="butt" />` : ''}
          ${remLen > 0 ? `<circle cx="50" cy="50" r="${r}" fill="none" stroke="${remCol}" stroke-width="11" stroke-dasharray="${remLen.toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="${(-(doneLen + overLen)).toFixed(2)}" stroke-linecap="butt" />` : ''}
        </svg>
        <div class="hud-donut-center">
          <span class="hud-donut-pct">${pct}%</span>
          <span class="hud-donut-sub">${done}/${total} việc</span>
        </div>
      </div>
      <div class="hud-donut-legend">
        <div class="hud-legend-item">
          <span class="hud-legend-left"><span class="hud-legend-dot" style="background:${remCol}"></span>Tổng</span>
          <span class="hud-legend-val">${total}</span>
        </div>
        <div class="hud-legend-item">
          <span class="hud-legend-left"><span class="hud-legend-dot" style="background:${doneCol}"></span>Xong</span>
          <span class="hud-legend-val">${done}</span>
        </div>
        <div class="hud-legend-item">
          <span class="hud-legend-left"><span class="hud-legend-dot" style="background:${overCol}"></span>Trễ hạn</span>
          <span class="hud-legend-val ${overdue > 0 ? 'is-alert' : ''}">${overdue}</span>
        </div>
        <div class="hud-legend-item">
          <span class="hud-legend-left"><span class="hud-legend-dot" style="background:#0ea5e9"></span>Còn lại</span>
          <span class="hud-legend-val">${remaining}</span>
        </div>
      </div>
    `;
  }

  if (focusListEl) {
    const priorityRank = { high: 0, medium: 1, low: 2 };
    const topTasks = tasks
      .filter((t) => t.status !== 'done')
      .sort((a, b) => {
        const oa = isTaskOverdue(a) ? 0 : 1;
        const ob = isTaskOverdue(b) ? 0 : 1;
        if (oa !== ob) return oa - ob;
        return (priorityRank[a.priority] ?? 2) - (priorityRank[b.priority] ?? 2);
      })
      .slice(0, 3);

    if (!topTasks.length) {
      focusListEl.innerHTML = `<div style="font-size:10.5px;color:var(--jade-text-muted)">Không có việc gấp hôm nay.</div>`;
    } else {
      focusListEl.innerHTML = topTasks
        .map((t) => {
          const isOv = isTaskOverdue(t);
          return `<button type="button" class="hud-focus-item" data-focus-pillar="${escapeHtml(t.pillarId)}" title="${escapeHtml(t.title)}">
            <span class="hud-focus-dot ${isOv ? '' : 'is-high'}"></span>
            <span class="hud-focus-text">${escapeHtml(t.title)}</span>
          </button>`;
        })
        .join('');
      if (typeof onFocusTask === 'function') {
        focusListEl.querySelectorAll('[data-focus-pillar]').forEach((btn) => {
          btn.addEventListener('click', () => onFocusTask(btn.dataset.focusPillar));
        });
      }
    }
  }

  if (themeLbl) {
    themeLbl.textContent = theme === 'dark' ? 'Ngân hà Tối' : 'Ngân hà Sáng';
  }
  if (themeIcon) {
    const nextIcon = theme === 'dark' ? 'moon' : 'sun';
    if (themeIcon.getAttribute('data-lucide') !== nextIcon) {
      themeIcon.setAttribute('data-lucide', nextIcon);
      refreshIcons(themeIcon.parentElement);
    }
  }
}

/**
 * Right Glass Detail Drawer with specialized metrics for each of the 6 VIFUSOFT pillars
 */
export class PillarDrawer {
  constructor({ onClose, onAddTask, onStatusChange, onEditTask, onDeleteTask, onAskGeminiTask, onViewTaskResult, isTaskRunning }) {
    this.onClose = onClose;
    this.onAddTask = onAddTask;
    this.onStatusChange = onStatusChange;
    this.onEditTask = onEditTask;
    this.onDeleteTask = onDeleteTask;
    this.onAskGeminiTask = onAskGeminiTask || (() => {});
    this.onViewTaskResult = onViewTaskResult || this.onAskGeminiTask;
    this.isTaskRunning = isTaskRunning || (() => false);

    this.drawerEl = document.getElementById('pillar-drawer');
    this.backdropEl = document.getElementById('drawer-backdrop');
    this.iconBadgeEl = document.getElementById('drawer-icon-badge');
    this.subtitleEl = document.getElementById('drawer-subtitle');
    this.titleEl = document.getElementById('drawer-title');
    this.descEl = document.getElementById('drawer-description');
    this.overviewWrapEl = document.getElementById('drawer-overview-wrap');
    this.tasksCollapsedEl = document.getElementById('drawer-tasks-collapsed');
    this.tasksCountEl = document.getElementById('drawer-tasks-count');
    this.expandTasksBtn = document.getElementById('drawer-expand-tasks-btn');
    this.tasksExpandedEl = document.getElementById('drawer-tasks-expanded');
    this.backOverviewBtn = document.getElementById('drawer-back-overview-btn');
    this.addTaskExpandedBtn = document.getElementById('drawer-add-task-expanded-btn');
    this.ratioEl = document.getElementById('drawer-progress-ratio');
    this.fillEl = document.getElementById('drawer-progress-fill');
    this.pctEl = document.getElementById('drawer-progress-percent');
    this.breakdownEl = document.getElementById('drawer-progress-breakdown');
    this.overdueChipEl = document.getElementById('drawer-overdue-chip');
    this.overdueTextEl = document.getElementById('drawer-overdue-text');
    this.metricsEl = document.getElementById('drawer-metrics-container');
    this.taskFilterEl = document.getElementById('drawer-task-filter');
    this.taskListEl = document.getElementById('drawer-task-list');
    this.closeBtn = document.getElementById('drawer-close-btn');
    this.addTaskBtn = document.getElementById('drawer-add-task-btn');

    this.activePillarId = null;
    this.currentData = null;
    this.isTasksExpanded = false;

    this.closeBtn.addEventListener('click', () => this.close());
    this.backdropEl.addEventListener('click', () => this.close());
    this.addTaskBtn?.addEventListener('click', () => {
      if (this.activePillarId) this.onAddTask(this.activePillarId);
    });
    this.addTaskExpandedBtn?.addEventListener('click', () => {
      if (this.activePillarId) this.onAddTask(this.activePillarId);
    });
    this.expandTasksBtn?.addEventListener('click', () => this.setTasksExpanded(true));
    this.backOverviewBtn?.addEventListener('click', () => this.setTasksExpanded(false));
    this.taskFilterEl.addEventListener('change', () => this._renderTasks());
  }

  setTasksExpanded(expanded) {
    this.isTasksExpanded = Boolean(expanded);
    this.overviewWrapEl?.classList.toggle('hidden', this.isTasksExpanded);
    this.tasksCollapsedEl?.classList.toggle('hidden', this.isTasksExpanded);
    this.tasksExpandedEl?.classList.toggle('hidden', !this.isTasksExpanded);
    if (this.isTasksExpanded) {
      this._renderTasks();
    }
  }

  open(pillarId, dashboardData) {
    this.activePillarId = pillarId;
    this.currentData = dashboardData;
    this.taskFilterEl.value = 'all';
    this.setTasksExpanded(false);
    this.drawerEl.classList.remove('hidden', 'is-closing');
    this.backdropEl.classList.remove('hidden');
    this.drawerEl.setAttribute('aria-hidden', 'false');
    this.render(dashboardData);
  }

  close() {
    const hadOpen = Boolean(this.activePillarId);
    this.activePillarId = null;
    this.backdropEl?.classList.add('hidden');
    this.drawerEl?.setAttribute('aria-hidden', 'true');
    if (!hadOpen) {
      this.drawerEl?.classList.add('hidden');
      this.drawerEl?.classList.remove('is-closing');
      return;
    }
    this.drawerEl?.classList.add('is-closing');
    setTimeout(() => {
      if (!this.activePillarId) {
        this.drawerEl?.classList.add('hidden');
      }
    }, 260);
    this.onClose();
  }

  isOpen() {
    return Boolean(this.activePillarId);
  }

  render(dashboardData) {
    if (!this.activePillarId || !dashboardData) return;
    this.currentData = dashboardData;
    const pillar = PILLAR_MAP[this.activePillarId];
    if (!pillar) return;

    this.iconBadgeEl.innerHTML = `<i data-lucide="${escapeHtml(pillar.icon)}"></i>`;
    this.iconBadgeEl.style.background = `${pillar.colorHex}26`;
    this.iconBadgeEl.style.color = pillar.colorHex;
    this.subtitleEl.textContent = pillar.enName;
    this.titleEl.textContent = pillar.name;
    this.descEl.textContent = pillar.description;

    const tasks = (dashboardData.tasks || []).filter((t) => t.pillarId === pillar.id);
    if (this.tasksCountEl) this.tasksCountEl.textContent = String(tasks.length);
    const done = tasks.filter((t) => t.status === 'done').length;
    const inProgress = tasks.filter((t) => t.status === 'in_progress').length;
    const todo = tasks.filter((t) => t.status === 'todo').length;
    const overdue = tasks.filter(isTaskOverdue).length;
    const pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0;

    this.ratioEl.textContent = `${done}/${tasks.length}`;
    this.fillEl.style.width = `${pct}%`;
    this.pctEl.textContent = `${pct}% hoàn thành`;
    this.breakdownEl.textContent = `${todo} chờ • ${inProgress} đang làm`;

    if (overdue > 0) {
      this.overdueChipEl.classList.remove('hidden');
      this.overdueTextEl.textContent = `${overdue} trễ hạn`;
    } else {
      this.overdueChipEl.classList.add('hidden');
    }

    this._renderSpecializedMetrics(pillar.id, (dashboardData.metrics || {})[pillar.id] || {});
    this._renderTasks();
    refreshIcons(this.drawerEl);
  }

  _renderSpecializedMetrics(pillarId, m) {
    let html = '';

    if (pillarId === 'product_lab') {
      const apps = Array.isArray(m.apps) ? m.apps : [];
      html = `
        <div class="kpi-grid" style="margin-bottom:10px">
          <div class="kpi-card accent-blue">
            <span class="kpi-label"><i data-lucide="layers"></i>Tổng ứng dụng</span>
            <span class="kpi-value">${formatNumber(m.totalApps || apps.length)}</span>
          </div>
          <div class="kpi-card accent-emerald">
            <span class="kpi-label"><i data-lucide="rocket"></i>Đã phát hành</span>
            <span class="kpi-value">${formatNumber(m.releasedApps || 0)}</span>
          </div>
        </div>
        <div class="app-progress-list">
          ${apps
            .map(
              (a) => `
              <div class="app-progress-item">
                <div class="app-item-top">
                  <span class="app-code-chip">${escapeHtml(a.code)}</span>
                  <div class="app-item-tags">
                    <span class="mini-tag ${a.pdfReady ? '' : 'is-pending'}">${a.pdfReady ? 'PDF sẵn sàng' : 'Chờ PDF'}</span>
                    <span class="mini-tag ${a.kbReady ? '' : 'is-pending'}">${a.kbReady ? 'KB OK' : 'Chờ KB'}</span>
                  </div>
                </div>
                <div class="app-item-bar-row">
                  <div class="progress-track">
                    <div class="progress-fill" style="width:${Math.min(100, Math.max(0, Number(a.progress) || 0))}%"></div>
                  </div>
                  <span class="app-item-pct">${Number(a.progress) || 0}%</span>
                </div>
              </div>`
            )
            .join('')}
        </div>
      `;
    } else if (pillarId === 'media_hub') {
      const totalViews =
        (Number(m.youtubeViews) || 0) +
        (Number(m.facebookViews) || 0) +
        (Number(m.tiktokViews) || 0);
      html = `
        <div class="kpi-grid">
          <div class="kpi-card span-2 accent-emerald">
            <span class="kpi-label"><i data-lucide="eye"></i>Tổng lượt xem đa kênh</span>
            <span class="kpi-value">${formatNumber(totalViews)}</span>
            <span class="kpi-sub">${formatNumber(m.demoVideos || 0)} video demo • ${formatNumber(m.scheduledPosts || 0)} bài lên lịch</span>
          </div>
          <div class="kpi-card accent-danger">
            <span class="kpi-label"><i data-lucide="youtube"></i>YouTube Views</span>
            <span class="kpi-value">${formatNumber(m.youtubeViews || 0)}</span>
          </div>
          <div class="kpi-card accent-blue">
            <span class="kpi-label"><i data-lucide="share-2"></i>Facebook Views</span>
            <span class="kpi-value">${formatNumber(m.facebookViews || 0)}</span>
          </div>
          <div class="kpi-card span-2 accent-cyan">
            <span class="kpi-label"><i data-lucide="clapperboard"></i>TikTok Views</span>
            <span class="kpi-value">${formatNumber(m.tiktokViews || 0)}</span>
          </div>
        </div>
        ${renderSparklineCard('Xu hướng lượt xem', m.trend7d, ' views', '#f97316', '7 ngày gần nhất')}
      `;
    } else if (pillarId === 'sales_orders') {
      html = `
        <div class="kpi-grid">
          <div class="kpi-card span-2 accent-emerald">
            <span class="kpi-label"><i data-lucide="banknote"></i>Doanh thu tháng</span>
            <span class="kpi-value">${escapeHtml(formatCurrencyVND(m.revenueMonth || 0))}</span>
            <span class="kpi-sub">Nguồn đơn hàng: vifusoft.com</span>
          </div>
          <div class="kpi-card accent-blue">
            <span class="kpi-label"><i data-lucide="package-check"></i>Số app bán được</span>
            <span class="kpi-value">${formatNumber(m.appsSold || 0)}</span>
          </div>
          <div class="kpi-card accent-cyan">
            <span class="kpi-label"><i data-lucide="shopping-cart"></i>Đơn từ vifusoft.com</span>
            <span class="kpi-value">${formatNumber(m.websiteOrders || 0)}</span>
            <span class="kpi-sub">${formatNumber(m.pendingOrders || 0)} đơn chờ xác nhận</span>
          </div>
        </div>
        ${renderSparklineCard('Doanh thu (triệu đ)', m.trend7d, ' tr', '#0284c7', '7 ngày gần nhất')}
      `;
    } else if (pillarId === 'license_center') {
      html = `
        <div class="kpi-grid">
          <div class="kpi-card accent-blue">
            <span class="kpi-label"><i data-lucide="key-round"></i>Tổng key đã cấp</span>
            <span class="kpi-value">${formatNumber(m.totalKeysIssued || 0)}</span>
            <span class="kpi-sub">${formatNumber(m.activeKeys || 0)} đang hoạt động</span>
          </div>
          <div class="kpi-card accent-amber">
            <span class="kpi-label"><i data-lucide="clock-alert"></i>Key sắp hết hạn</span>
            <span class="kpi-value">${formatNumber(m.expiringSoon || 0)}</span>
            <span class="kpi-sub">Trong vòng 15 ngày tới</span>
          </div>
          <div class="kpi-card span-2 accent-danger">
            <span class="kpi-label"><i data-lucide="shield-alert"></i>Lỗi kích hoạt cần kiểm tra</span>
            <span class="kpi-value">${formatNumber(m.activationErrors || 0)}</span>
          </div>
        </div>
      `;
    } else if (pillarId === 'cskh_chatbot') {
      html = `
        <div class="kpi-grid">
          <div class="kpi-card accent-purple">
            <span class="kpi-label"><i data-lucide="messages-square"></i>Số lượt hỏi bot</span>
            <span class="kpi-value">${formatNumber(m.totalInquiries || 0)}</span>
            <span class="kpi-sub">Phản hồi TB ${formatNumber(m.avgReplyMinutes || 0)} phút</span>
          </div>
          <div class="kpi-card accent-emerald">
            <span class="kpi-label"><i data-lucide="bot"></i>Tỷ lệ bot tự giải quyết</span>
            <span class="kpi-value">${Number(m.botResolvedRate || 0).toFixed(1)}%</span>
          </div>
          <div class="kpi-card span-2 accent-danger">
            <span class="kpi-label"><i data-lucide="headphones"></i>Ticket cần admin xử lý</span>
            <span class="kpi-value">${formatNumber(m.adminTickets || 0)}</span>
          </div>
        </div>
        ${renderSparklineCard('Tỷ lệ bot tự giải quyết', m.trend7d, '%', '#8b5cf6', '7 ngày gần nhất')}
      `;
    } else if (pillarId === 'finance_ops') {
      const net = (Number(m.monthlyRevenue) || 0) - (Number(m.monthlyExpense) || 0);
      html = `
        <div class="kpi-grid">
          <div class="kpi-card accent-emerald">
            <span class="kpi-label"><i data-lucide="trending-up"></i>Thu tháng</span>
            <span class="kpi-value">${escapeHtml(formatCurrencyVND(m.monthlyRevenue || 0))}</span>
          </div>
          <div class="kpi-card accent-amber">
            <span class="kpi-label"><i data-lucide="trending-down"></i>Chi vận hành</span>
            <span class="kpi-value">${escapeHtml(formatCurrencyVND(m.monthlyExpense || 0))}</span>
          </div>
          <div class="kpi-card accent-blue">
            <span class="kpi-label"><i data-lucide="wallet"></i>Lợi nhuận ròng</span>
            <span class="kpi-value">${escapeHtml(formatCurrencyVND(net))}</span>
          </div>
          <div class="kpi-card accent-purple">
            <span class="kpi-label"><i data-lucide="sparkles"></i>Chi phí công cụ AI</span>
            <span class="kpi-value">${escapeHtml(formatCurrencyVND(m.aiToolsCost || 0))}</span>
          </div>
          <div class="kpi-card span-2 accent-cyan">
            <span class="kpi-label"><i data-lucide="globe"></i>Tên miền &amp; Sao lưu mã nguồn</span>
            <span class="kpi-sub"><strong>vifusoft.com:</strong> ${escapeHtml(m.domainStatus || 'Đang kiểm tra')}</span>
            <span class="kpi-sub"><strong>Backup:</strong> ${escapeHtml(m.backupStatus || 'Ổn định')} (${escapeHtml(formatDateVN(m.lastBackupDate))})</span>
          </div>
        </div>
        ${renderSparklineCard('Tăng trưởng doanh thu (triệu đ)', m.trend6m, ' tr', '#d97706', '6 tháng gần nhất')}
      `;
    }

    this.metricsEl.innerHTML = html;
  }

  _renderTasks() {
    if (!this.activePillarId || !this.currentData) return;
    const filter = this.taskFilterEl.value;
    let tasks = (this.currentData.tasks || []).filter((t) => t.pillarId === this.activePillarId);
    if (filter === 'overdue') {
      tasks = tasks.filter(isTaskOverdue);
    } else if (filter !== 'all') {
      tasks = tasks.filter((t) => t.status === filter);
    }

    if (!tasks.length) {
      this.taskListEl.innerHTML = `
        <div class="empty-state">
          <i data-lucide="clipboard-list"></i>
          <div>Chưa có tác vụ khớp bộ lọc</div>
        </div>
      `;
      refreshIcons(this.taskListEl);
      return;
    }

    this.taskListEl.innerHTML = tasks
      .map((t) => {
        const overdue = isTaskOverdue(t);
        const pr = t.priority || 'medium';
        const statusOpts = Object.entries(STATUS_LABELS)
          .map(([k, lbl]) => `<option value="${k}" ${t.status === k ? 'selected' : ''}>${escapeHtml(lbl)}</option>`)
          .join('');
        return `
          <div class="task-card ${overdue ? 'is-overdue' : ''} ${t.status === 'done' ? 'is-done' : ''}">
            <div class="task-top">
              <h4 class="task-title">${escapeHtml(t.title)}</h4>
              <span class="tag-soft tag-priority-${escapeHtml(pr)}">${escapeHtml(PRIORITY_LABELS[pr] || pr)}</span>
            </div>
            ${t.note ? `<p class="task-note">${escapeHtml(t.note)}</p>` : ''}
            <div class="task-meta-row">
              <div class="task-tags">
                ${
                  t.dueDate
                    ? `<span class="tag-soft tag-date ${overdue ? 'is-overdue' : ''}">
                         <i data-lucide="calendar-clock"></i>
                         <span>${escapeHtml(formatDateVN(t.dueDate))}${overdue ? ' • Trễ hạn' : ''}</span>
                       </span>`
                    : ''
                }
                ${
                  t.aiAssignee && t.aiAssignee !== 'none'
                    ? `<button type="button" class="ai-assignee-badge is-${escapeHtml(t.aiAssignee)}" data-drawer-ai="${escapeHtml(t.id)}" title="${t.aiAssignee === 'gemini' ? 'Mở Linh Nhi hỗ trợ việc này' : 'Đã gắn Antigravity AI_Jobs'}">
                         <i data-lucide="${t.aiAssignee === 'gemini' ? 'sparkles' : 'cpu'}"></i>
                         <span>${escapeHtml(AI_ASSIGNEE_LABELS[t.aiAssignee] || t.aiAssignee)}</span>
                       </button>`
                    : ''
                }
                ${
                  this.isTaskRunning(t.id)
                    ? `<button type="button" class="ai-result-chip is-running" data-drawer-result="${escapeHtml(t.id)}" title="Linh Nhi đang phân tích và thực hiện">
                         <i data-lucide="loader-2" class="spin"></i>
                         <span>Linh Nhi đang làm…</span>
                       </button>`
                    : t.aiResult
                    ? `<button type="button" class="ai-result-chip ${String(t.aiResult).startsWith('[Lỗi tự động xử lý]') ? 'is-error' : 'is-ready'}" data-drawer-result="${escapeHtml(t.id)}" title="Xem chi tiết kết quả">
                         <i data-lucide="${String(t.aiResult).startsWith('[Lỗi tự động xử lý]') ? 'alert-triangle' : 'file-text'}"></i>
                         <span>${String(t.aiResult).startsWith('[Lỗi tự động xử lý]') ? 'Lỗi AI — Xem' : 'Xem kết quả'}</span>
                       </button>`
                    : ''
                }
              </div>
            </div>
            <div class="task-actions-bar">
              <select class="inline-status-select" data-drawer-status="${escapeHtml(t.id)}" aria-label="Cập nhật trạng thái">
                ${statusOpts}
              </select>
              <div class="task-icon-actions">
                <button type="button" class="act-ico-btn" data-drawer-edit="${escapeHtml(t.id)}" title="Chỉnh sửa">
                  <i data-lucide="pencil"></i>
                </button>
                <button type="button" class="act-ico-btn is-danger" data-drawer-delete="${escapeHtml(t.id)}" title="Xóa">
                  <i data-lucide="trash-2"></i>
                </button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    this.taskListEl.querySelectorAll('[data-drawer-status]').forEach((sel) => {
      sel.addEventListener('change', () => this.onStatusChange(sel.dataset.drawerStatus, sel.value));
    });
    this.taskListEl.querySelectorAll('[data-drawer-ai]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const task = (this.currentData?.tasks || []).find((x) => x.id === btn.dataset.drawerAi);
        if (task) {
          if (task.aiResult || this.isTaskRunning(task.id)) this.onViewTaskResult(task);
          else this.onAskGeminiTask(task);
        }
      });
    });
    this.taskListEl.querySelectorAll('[data-drawer-result]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const task = (this.currentData?.tasks || []).find((x) => x.id === btn.dataset.drawerResult);
        if (task) this.onViewTaskResult(task);
      });
    });
    this.taskListEl.querySelectorAll('[data-drawer-edit]').forEach((btn) => {
      btn.addEventListener('click', () => this.onEditTask(btn.dataset.drawerEdit));
    });
    this.taskListEl.querySelectorAll('[data-drawer-delete]').forEach((btn) => {
      btn.addEventListener('click', () => this.onDeleteTask(btn.dataset.drawerDelete));
    });

    refreshIcons(this.taskListEl);
  }
}

/**
 * Custom Glass Confirm Modal (Replaces window.confirm / alert / prompt)
 */
export class ConfirmModal {
  constructor({ onVisibilityChange } = {}) {
    this.onVisibilityChange = onVisibilityChange || (() => {});
    this.overlay = document.getElementById('confirm-modal');
    this.titleEl = document.getElementById('confirm-modal-title');
    this.descEl = document.getElementById('confirm-modal-desc');
    this.detailEl = document.getElementById('confirm-modal-detail');
    this.cancelBtn = document.getElementById('confirm-cancel-btn');
    this.acceptBtn = document.getElementById('confirm-accept-btn');
    this.resolver = null;

    this.cancelBtn.addEventListener('click', () => this._finish(false));
    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) this._finish(false);
    });
    this.acceptBtn.addEventListener('click', () => this._finish(true));
  }

  open({ title, description, detail, confirmText = 'Xác nhận xóa' }) {
    this.titleEl.textContent = title || 'Xác nhận thao tác';
    this.descEl.textContent = description || 'Bạn có chắc chắn muốn tiếp tục?';
    this.detailEl.textContent = detail || '';
    this.detailEl.classList.toggle('hidden', !detail);
    this.acceptBtn.innerHTML = `<i data-lucide="trash-2"></i><span>${escapeHtml(confirmText)}</span>`;
    refreshIcons(this.acceptBtn);
    this.overlay.classList.remove('hidden');
    this.onVisibilityChange(true);

    return new Promise((resolve) => {
      this.resolver = resolve;
    });
  }

  _finish(accepted) {
    this.overlay.classList.add('hidden');
    this.onVisibilityChange(false);
    if (this.resolver) {
      const fn = this.resolver;
      this.resolver = null;
      fn(accepted);
    }
  }
}

/**
 * Task Create / Edit Glass Modal (with Custom Date + Hour + Minute Popup & AI Assignee)
 */
export class TaskModal {
  constructor({ onSubmit, onVisibilityChange }) {
    this.onSubmit = onSubmit;
    this.onVisibilityChange = onVisibilityChange || (() => {});
    this.overlay = document.getElementById('task-modal');
    this.titleEl = document.getElementById('task-modal-title');
    this.form = document.getElementById('task-form');
    this.idInput = document.getElementById('task-form-id');
    this.titleInput = document.getElementById('task-form-title');
    this.pillarInput = document.getElementById('task-form-pillar');
    this.statusInput = document.getElementById('task-form-status');
    this.priorityInput = document.getElementById('task-form-priority');
    this.dueInput = document.getElementById('task-form-due');
    this.dueTrigger = document.getElementById('task-form-due-trigger');
    this.dueDisplay = document.getElementById('task-form-due-display');
    this.aiAssigneeInput = document.getElementById('task-form-ai-assignee');
    this.noteInput = document.getElementById('task-form-note');
    this.errorEl = document.getElementById('task-form-error');
    this.errorTextEl = document.getElementById('task-form-error-text');
    this.submitBtn = document.getElementById('task-form-submit-btn');

    // DateTime Popup elements
    this.dtPopover = document.getElementById('datetime-picker-popover');
    this.dtMonthLabel = document.getElementById('dt-month-label');
    this.dtCalGrid = document.getElementById('dt-cal-grid');
    this.dtHourSel = document.getElementById('dt-hour-select');
    this.dtMinSel = document.getElementById('dt-minute-select');
    this.dtViewYear = new Date().getFullYear();
    this.dtViewMonth = new Date().getMonth();
    this.dtSelectedDate = ''; // YYYY-MM-DD
    this.dtHour = '17';
    this.dtMinute = '00';

    this._initTimeSelects();

    this.pillarInput.innerHTML = PILLARS.map(
      (p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`
    ).join('');

    document.getElementById('task-modal-close-btn').addEventListener('click', () => this.close());
    document.getElementById('task-modal-cancel-btn').addEventListener('click', () => this.close());
    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) this.close();
    });

    this.dueTrigger?.addEventListener('click', (e) => {
      e.stopPropagation();
      this._toggleDateTimePicker();
    });
    document.getElementById('dt-prev-month')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.dtViewMonth--;
      if (this.dtViewMonth < 0) { this.dtViewMonth = 11; this.dtViewYear--; }
      this._renderCalendar();
    });
    document.getElementById('dt-next-month')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.dtViewMonth++;
      if (this.dtViewMonth > 11) { this.dtViewMonth = 0; this.dtViewYear++; }
      this._renderCalendar();
    });
    this.dtHourSel?.addEventListener('change', () => {
      this.dtHour = this.dtHourSel.value;
      this._syncDueFromPicker();
    });
    this.dtMinSel?.addEventListener('change', () => {
      this.dtMinute = this.dtMinSel.value;
      this._syncDueFromPicker();
    });
    document.getElementById('dt-clear-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this._setDueValue('');
      this._closeDateTimePicker();
    });
    document.getElementById('dt-today-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const now = new Date();
      this.dtViewYear = now.getFullYear();
      this.dtViewMonth = now.getMonth();
      this.dtSelectedDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      this.dtHour = String(now.getHours()).padStart(2, '0');
      this.dtMinute = String(now.getMinutes()).padStart(2, '0');
      this.dtHourSel.value = this.dtHour;
      this.dtMinSel.value = this.dtMinute;
      this._syncDueFromPicker();
      this._renderCalendar();
    });
    document.getElementById('dt-done-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!this.dtSelectedDate) {
        const now = new Date();
        this.dtSelectedDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      }
      this._syncDueFromPicker();
      this._closeDateTimePicker();
    });
    document.addEventListener('click', (e) => {
      if (!this.dtPopover || this.dtPopover.classList.contains('hidden')) return;
      if (this.dtPopover.contains(e.target) || this.dueTrigger?.contains(e.target)) return;
      this._closeDateTimePicker();
    });

    this.form.addEventListener('submit', async (e) => {
      e.preventDefault();
      this.errorEl.classList.add('hidden');
      const title = this.titleInput.value.trim();
      if (!title) {
        this.errorTextEl.textContent = 'Vui lòng nhập tiêu đề công việc.';
        this.errorEl.classList.remove('hidden');
        this.titleInput.focus();
        return;
      }

      const payload = {
        pillarId: this.pillarInput.value,
        title,
        status: this.statusInput.value,
        priority: this.priorityInput.value,
        dueDate: this.dueInput.value,
        aiAssignee: this.aiAssigneeInput ? this.aiAssigneeInput.value : 'none',
        note: this.noteInput.value.trim(),
      };
      const editId = this.idInput.value.trim();

      setButtonLoading(this.submitBtn, true, 'Đang lưu…');
      try {
        await this.onSubmit(editId || null, payload);
        this.close();
      } catch (err) {
        this.errorTextEl.textContent = err.message || 'Không lưu được công việc.';
        this.errorEl.classList.remove('hidden');
      } finally {
        setButtonLoading(this.submitBtn, false);
      }
    });
  }

  _initTimeSelects() {
    if (this.dtHourSel) {
      this.dtHourSel.innerHTML = Array.from({ length: 24 }, (_, i) => {
        const v = String(i).padStart(2, '0');
        return `<option value="${v}">${v}</option>`;
      }).join('');
    }
    if (this.dtMinSel) {
      this.dtMinSel.innerHTML = Array.from({ length: 60 }, (_, i) => {
        const v = String(i).padStart(2, '0');
        return `<option value="${v}">${v}</option>`;
      }).join('');
    }
  }

  _setDueValue(val) {
    const raw = String(val || '').trim();
    if (!raw) {
      this.dtSelectedDate = '';
      this.dtHour = '17';
      this.dtMinute = '00';
      this.dueInput.value = '';
      if (this.dueDisplay) this.dueDisplay.textContent = 'Chọn ngày, giờ, phút…';
      return;
    }
    const [dPart, tPart] = raw.split('T');
    this.dtSelectedDate = dPart.slice(0, 10);
    const [y, m] = this.dtSelectedDate.split('-').map(Number);
    if (y && m) {
      this.dtViewYear = y;
      this.dtViewMonth = m - 1;
    }
    if (tPart && tPart.includes(':')) {
      const [hh, mm] = tPart.split(':');
      this.dtHour = String(hh).padStart(2, '0').slice(0, 2);
      this.dtMinute = String(mm).padStart(2, '0').slice(0, 2);
      this.dueInput.value = `${this.dtSelectedDate}T${this.dtHour}:${this.dtMinute}`;
    } else {
      this.dtHour = '17';
      this.dtMinute = '00';
      this.dueInput.value = this.dtSelectedDate;
    }
    if (this.dtHourSel) this.dtHourSel.value = this.dtHour;
    if (this.dtMinSel) this.dtMinSel.value = this.dtMinute;
    if (this.dueDisplay) this.dueDisplay.textContent = formatDateVN(this.dueInput.value);
  }

  _syncDueFromPicker() {
    if (!this.dtSelectedDate) return;
    this.dueInput.value = `${this.dtSelectedDate}T${this.dtHour}:${this.dtMinute}`;
    if (this.dueDisplay) this.dueDisplay.textContent = formatDateVN(this.dueInput.value);
  }

  _toggleDateTimePicker() {
    if (!this.dtPopover) return;
    const isHidden = this.dtPopover.classList.contains('hidden');
    if (isHidden) {
      if (this.dtHourSel) this.dtHourSel.value = this.dtHour;
      if (this.dtMinSel) this.dtMinSel.value = this.dtMinute;
      this._renderCalendar();
      this.dtPopover.classList.remove('hidden');
      refreshIcons(this.dtPopover);
    } else {
      this._closeDateTimePicker();
    }
  }

  _closeDateTimePicker() {
    this.dtPopover?.classList.add('hidden');
  }

  _renderCalendar() {
    if (!this.dtCalGrid || !this.dtMonthLabel) return;
    const monthNames = ['Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6', 'Tháng 7', 'Tháng 8', 'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12'];
    this.dtMonthLabel.textContent = `${monthNames[this.dtViewMonth]} / ${this.dtViewYear}`;

    const first = new Date(this.dtViewYear, this.dtViewMonth, 1);
    const startOffset = (first.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(this.dtViewYear, this.dtViewMonth + 1, 0).getDate();
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    let html = '';
    for (let i = 0; i < startOffset; i++) {
      html += `<span class="dt-day-btn is-empty"></span>`;
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${this.dtViewYear}-${String(this.dtViewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const cls = ['dt-day-btn'];
      if (iso === todayStr) cls.push('is-today');
      if (iso === this.dtSelectedDate) cls.push('is-selected');
      html += `<button type="button" class="${cls.join(' ')}" data-dt-day="${iso}">${d}</button>`;
    }
    this.dtCalGrid.innerHTML = html;
    this.dtCalGrid.querySelectorAll('[data-dt-day]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.dtSelectedDate = btn.dataset.dtDay;
        this._syncDueFromPicker();
        this._renderCalendar();
      });
    });
  }

  openCreate(defaultPillarId = PILLARS[0].id, defaultStatus = 'todo') {
    this.idInput.value = '';
    this.titleEl.innerHTML = `<i data-lucide="plus-circle"></i><span>Thêm việc mới</span>`;
    this.titleInput.value = '';
    this.pillarInput.value = defaultPillarId;
    this.statusInput.value = defaultStatus || 'todo';
    this.priorityInput.value = 'medium';
    this._setDueValue('');
    if (this.aiAssigneeInput) this.aiAssigneeInput.value = 'none';
    this.noteInput.value = '';
    this.errorEl.classList.add('hidden');
    this._closeDateTimePicker();
    this.overlay.classList.remove('hidden');
    this.onVisibilityChange(true);
    refreshIcons(this.titleEl);
    setTimeout(() => this.titleInput.focus(), 50);
  }

  openEdit(task) {
    this.idInput.value = task.id;
    this.titleEl.innerHTML = `<i data-lucide="pencil"></i><span>Chỉnh sửa việc</span>`;
    this.titleInput.value = task.title || '';
    this.pillarInput.value = task.pillarId || PILLARS[0].id;
    this.statusInput.value = task.status || 'todo';
    this.priorityInput.value = task.priority || 'medium';
    this._setDueValue(task.dueDate || '');
    if (this.aiAssigneeInput) this.aiAssigneeInput.value = task.aiAssignee || 'none';
    this.noteInput.value = task.note || '';
    this.errorEl.classList.add('hidden');
    this._closeDateTimePicker();
    this.overlay.classList.remove('hidden');
    this.onVisibilityChange(true);
    refreshIcons(this.titleEl);
    setTimeout(() => this.titleInput.focus(), 50);
  }

  close() {
    this._closeDateTimePicker();
    this.overlay.classList.add('hidden');
    this.onVisibilityChange(false);
  }
}

/**
 * Notification / Action Center Popover (Priority Alerts + Persistent Audit Log)
 */
export class AlertsPopover {
  constructor({ getDashboard, getLogs, onOpenPillar, onOpenBriefing }) {
    this.getDashboard = getDashboard;
    this.getLogs = getLogs;
    this.onOpenPillar = onOpenPillar;
    this.onOpenBriefing = onOpenBriefing;

    this.triggerBtn = document.getElementById('alerts-open-btn');
    this.badgeCountEl = document.getElementById('alerts-badge-count');
    this.popoverEl = document.getElementById('alerts-popover');
    this.closeBtn = document.getElementById('alerts-close-btn');
    this.tabPriority = document.getElementById('alerts-tab-priority');
    this.tabLog = document.getElementById('alerts-tab-log');
    this.listEl = document.getElementById('alerts-list');
    this.briefingBtn = document.getElementById('alerts-briefing-btn');
    this.logCountEl = document.getElementById('alerts-log-count');

    this.activeTab = 'priority';
    this._bindEvents();
  }

  _bindEvents() {
    this.triggerBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggle();
    });
    this.closeBtn?.addEventListener('click', () => this.close());
    this.tabPriority?.addEventListener('click', () => {
      this.activeTab = 'priority';
      this._syncTabs();
      this.render();
    });
    this.tabLog?.addEventListener('click', () => {
      this.activeTab = 'log';
      this._syncTabs();
      this.render();
    });
    this.briefingBtn?.addEventListener('click', () => {
      this.close();
      this.onOpenBriefing();
    });
    document.addEventListener('click', (e) => {
      if (!this.isOpen()) return;
      if (this.popoverEl.contains(e.target) || this.triggerBtn.contains(e.target)) return;
      this.close();
    });
  }

  isOpen() {
    return this.popoverEl && !this.popoverEl.classList.contains('hidden');
  }

  toggle() {
    if (this.isOpen()) this.close();
    else this.open();
  }

  open() {
    if (!this.popoverEl) return;
    this.popoverEl.classList.remove('hidden');
    this._syncTabs();
    this.render();
  }

  close() {
    this.popoverEl?.classList.add('hidden');
  }

  _syncTabs() {
    const isP = this.activeTab === 'priority';
    this.tabPriority?.classList.toggle('active', isP);
    this.tabPriority?.setAttribute('aria-selected', String(isP));
    this.tabLog?.classList.toggle('active', !isP);
    this.tabLog?.setAttribute('aria-selected', String(!isP));
  }

  _buildAlerts(dashboard) {
    const alerts = [];
    const tasks = dashboard?.tasks || [];
    const m = dashboard?.metrics || {};

    tasks.filter(isTaskOverdue).forEach((t) => {
      alerts.push({
        level: 'danger',
        icon: 'alert-triangle',
        title: `Trễ hạn: ${t.title}`,
        meta: `${PILLAR_MAP[t.pillarId]?.shortName || t.pillarId} • Hạn ${formatDateVN(t.dueDate)}`,
        pillarId: t.pillarId,
      });
    });

    if ((m.license_center?.activationErrors || 0) > 0) {
      alerts.push({
        level: 'danger',
        icon: 'shield-alert',
        title: `${m.license_center.activationErrors} lỗi kích hoạt bản quyền cần xử lý`,
        meta: 'Bản Quyền',
        pillarId: 'license_center',
      });
    }
    if ((m.license_center?.expiringSoon || 0) > 0) {
      alerts.push({
        level: 'warn',
        icon: 'key-round',
        title: `${m.license_center.expiringSoon} key sắp hết hạn trong 15 ngày`,
        meta: 'Bản Quyền',
        pillarId: 'license_center',
      });
    }
    if ((m.sales_orders?.pendingOrders || 0) > 0) {
      alerts.push({
        level: 'warn',
        icon: 'shopping-cart',
        title: `${m.sales_orders.pendingOrders} đơn hàng chờ xác nhận từ vifusoft.com`,
        meta: 'Bán Hàng',
        pillarId: 'sales_orders',
      });
    }
    if ((m.cskh_chatbot?.adminTickets || 0) > 0) {
      alerts.push({
        level: 'warn',
        icon: 'headphones',
        title: `${m.cskh_chatbot.adminTickets} ticket CSKH đang chờ admin phản hồi`,
        meta: 'CSKH & Bot',
        pillarId: 'cskh_chatbot',
      });
    }

    return alerts;
  }

  updateBadge(dashboard) {
    if (!this.badgeCountEl) return;
    const count = dashboard ? this._buildAlerts(dashboard).length : 0;
    this.badgeCountEl.textContent = count > 9 ? '9+' : String(count);
    this.badgeCountEl.classList.toggle('hidden', count === 0);
  }

  render() {
    if (!this.listEl) return;
    const dashboard = this.getDashboard();
    const logs = this.getLogs() || [];
    this.updateBadge(dashboard);
    if (this.logCountEl) {
      this.logCountEl.textContent = `${logs.length} nhật ký`;
    }

    if (this.activeTab === 'priority') {
      const alerts = this._buildAlerts(dashboard);
      if (!alerts.length) {
        this.listEl.innerHTML = `<div style="padding:16px;text-align:center;font-size:12px;color:var(--jade-text-muted)">Tất cả chỉ số đều ổn định. Không có cảnh báo ưu tiên.</div>`;
        return;
      }
      this.listEl.innerHTML = alerts
        .map(
          (a) => `<button type="button" class="alert-row" data-alert-pillar="${escapeHtml(a.pillarId || '')}" data-alert-action="${escapeHtml(a.action || '')}">
            <span class="alert-row-ico ${a.level === 'warn' ? 'is-warn' : a.level === 'info' ? 'is-info' : ''}">
              <i data-lucide="${escapeHtml(a.icon)}"></i>
            </span>
            <span class="alert-row-body">
              <span class="alert-row-title">${escapeHtml(a.title)}</span>
              <span class="alert-row-meta">${escapeHtml(a.meta)}</span>
            </span>
          </button>`
        )
        .join('');
      this.listEl.querySelectorAll('.alert-row').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.close();
          if (btn.dataset.alertPillar) {
            this.onOpenPillar(btn.dataset.alertPillar);
          }
        });
      });
    } else {
      if (!logs.length) {
        this.listEl.innerHTML = `<div style="padding:16px;text-align:center;font-size:12px;color:var(--jade-text-muted)">Chưa có hoạt động nào được ghi nhận.</div>`;
        return;
      }
      this.listEl.innerHTML = logs
        .map(
          (item) => `<div class="alert-row" style="cursor:default">
            <span class="alert-row-ico is-info">
              <i data-lucide="history"></i>
            </span>
            <span class="alert-row-body">
              <span class="alert-row-title">${escapeHtml(item.text)}</span>
              <span class="alert-row-meta tabular">${escapeHtml(item.time)}</span>
            </span>
          </div>`
        )
        .join('');
    }
    refreshIcons(this.listEl);
  }
}

/**
 * Product Release Matrix Modal (QA / PDF / KB / Video Demo / Store Live)
 */
export class MatrixModal {
  constructor({ getDashboard, onToggleCheck, onVisibilityChange }) {
    this.getDashboard = getDashboard;
    this.onToggleCheck = onToggleCheck;
    this.onVisibilityChange = onVisibilityChange || (() => {});

    this.overlay = document.getElementById('matrix-modal');
    this.tbody = document.getElementById('matrix-table-body');
    this.closeBtn = document.getElementById('matrix-close-btn');

    this.closeBtn?.addEventListener('click', () => this.close());
    this.overlay?.addEventListener('click', (e) => {
      if (e.target === this.overlay) this.close();
    });
  }

  isOpen() {
    return this.overlay && !this.overlay.classList.contains('hidden');
  }

  open() {
    if (!this.overlay) return;
    this.render();
    this.overlay.classList.remove('hidden');
    this.onVisibilityChange(true);
    refreshIcons(this.overlay);
  }

  close() {
    if (!this.overlay) return;
    this.overlay.classList.add('hidden');
    this.onVisibilityChange(false);
  }

  render() {
    if (!this.tbody) return;
    const apps = this.getDashboard()?.metrics?.product_lab?.apps || [];
    const fields = ['qaReady', 'pdfReady', 'kbReady', 'demoVideoReady', 'storeLive'];

    this.tbody.innerHTML = apps
      .map((app) => {
        const checks = fields
          .map((f) => {
            const checked = Boolean(app[f]);
            return `<td style="text-align:center">
              <button type="button" class="matrix-check-btn ${checked ? 'is-checked' : ''}"
                data-code="${escapeHtml(app.code)}" data-field="${f}" data-val="${checked ? '0' : '1'}"
                aria-label="${escapeHtml(app.code)} ${f}">
                <i data-lucide="${checked ? 'check' : 'minus'}"></i>
              </button>
            </td>`;
          })
          .join('');

        return `<tr>
          <td><span class="matrix-code">${escapeHtml(app.code)}</span></td>
          <td class="matrix-progress-cell">
            <div class="matrix-progress-inner">
              <div class="progress-track"><div class="progress-fill" style="width:${Number(app.progress) || 0}%"></div></div>
              <span class="tabular" style="font-size:11.5px;font-weight:700">${Number(app.progress) || 0}%</span>
            </div>
          </td>
          ${checks}
          <td style="text-align:center"><span class="mini-tag ${app.storeLive ? '' : 'is-pending'}">${escapeHtml(app.stage || 'Đang xử lý')}</span></td>
        </tr>`;
      })
      .join('');

    this.tbody.querySelectorAll('.matrix-check-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.onToggleCheck(btn.dataset.code, btn.dataset.field, btn.dataset.val === '1');
      });
    });
    refreshIcons(this.tbody);
  }
}

/**
 * AI Task Result Viewer Modal (Displays full KetQua_AI markdown & connects straight to Linh Nhi chat)
 */
export class TaskResultModal {
  constructor({ onChatFurther, onEditTask, onRetryGeminiTask, isTaskRunning, onVisibilityChange } = {}) {
    this.onChatFurther = onChatFurther || (() => {});
    this.onEditTask = onEditTask || (() => {});
    this.onRetryGeminiTask = onRetryGeminiTask || (() => {});
    this.isTaskRunning = isTaskRunning || (() => false);
    this.onVisibilityChange = onVisibilityChange || (() => {});

    this.overlay = document.getElementById('ai-result-modal');
    this.metaEl = document.getElementById('ai-result-meta');
    this.titleEl = document.getElementById('ai-result-title');
    this.requestEl = document.getElementById('ai-result-request');
    this.bodyEl = document.getElementById('ai-result-body');
    this.closeBtn = document.getElementById('ai-result-close-btn');
    this.retryBtn = document.getElementById('ai-result-retry-btn');
    this.copyBtn = document.getElementById('ai-result-copy-btn');
    this.downloadBtn = document.getElementById('ai-result-download-btn');
    this.editBtn = document.getElementById('ai-result-edit-btn');
    this.chatBtn = document.getElementById('ai-result-chat-btn');
    this.currentTask = null;

    this.closeBtn?.addEventListener('click', () => this.close());
    this.overlay?.addEventListener('click', (e) => {
      if (e.target === this.overlay) this.close();
    });
    this.copyBtn?.addEventListener('click', async () => {
      const txt = String(this.currentTask?.aiResult || '').trim();
      if (!txt) return;
      try {
        await navigator.clipboard.writeText(txt);
        showToast('Đã sao chép toàn bộ kết quả.', 'success');
      } catch {
        showToast('Không truy cập được clipboard.', 'error');
      }
    });
    this.downloadBtn?.addEventListener('click', () => {
      const txt = String(this.currentTask?.aiResult || '').trim();
      if (!txt) return;
      const slug = String(this.currentTask?.title || 'ket-qua-linh-nhi')
        .toLowerCase()
        .replace(/[\\/:*?"<>|]+/g, '')
        .replace(/[^a-z0-9\u00C0-\u1EF9]+/gi, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48);
      const wordHtml = buildStyledDocHtml(this.currentTask?.title || 'Kết quả thực hiện', txt, true);
      downloadBlob(
        new Blob([wordHtml], { type: 'application/msword;charset=utf-8' }),
        `${slug || 'ket-qua'}.doc`
      );
      showToast('Đã tải file Word (.doc).', 'success');
    });
    this.editBtn?.addEventListener('click', () => {
      const task = this.currentTask;
      this.close();
      if (task) this.onEditTask(task.id);
    });
    this.retryBtn?.addEventListener('click', () => {
      if (this.currentTask) {
        this.onRetryGeminiTask(this.currentTask);
      }
    });
    this.chatBtn?.addEventListener('click', () => {
      const task = this.currentTask;
      this.close();
      if (task) this.onChatFurther(task);
    });
  }

  isOpen() {
    return this.overlay && !this.overlay.classList.contains('hidden');
  }

  open(task) {
    if (!this.overlay || !task) return;
    this.currentTask = task;
    this.render(task);
    this.overlay.classList.remove('hidden');
    this.onVisibilityChange(true);
    refreshIcons(this.overlay);
  }

  refreshIfTask(task) {
    if (!this.isOpen() || !task || !this.currentTask || task.id !== this.currentTask.id) return;
    this.currentTask = task;
    this.render(task);
    refreshIcons(this.overlay);
  }

  render(task) {
    const pillar = PILLAR_MAP[task.pillarId] || { shortName: 'Chung', colorHex: '#0284c7' };
    const statusLabel = STATUS_LABELS[task.status] || task.status;
    const assigneeLabel = AI_ASSIGNEE_LABELS[task.aiAssignee] || '';
    const running = this.isTaskRunning(task.id);
    const hasResult = Boolean(String(task.aiResult || '').trim());
    const isError = String(task.aiResult || '').startsWith('[Lỗi tự động xử lý]');

    if (this.metaEl) {
      this.metaEl.innerHTML = `
        <span class="pillar-mini-chip" style="--chip-color:${escapeHtml(pillar.colorHex)}">
          <span class="dot"></span>
          <span>${escapeHtml(pillar.shortName)}</span>
        </span>
        <span class="mini-tag ${task.status === 'done' ? '' : 'is-pending'}">${escapeHtml(statusLabel)}</span>
        ${assigneeLabel ? `<span class="ai-assignee-badge is-${escapeHtml(task.aiAssignee || 'none')}"><i data-lucide="${task.aiAssignee === 'gemini' ? 'sparkles' : 'cpu'}"></i><span>${escapeHtml(assigneeLabel)}</span></span>` : ''}
      `;
    }
    if (this.titleEl) {
      this.titleEl.textContent = task.title || 'Chi tiết kết quả';
    }

    const cleanNote = String(task.note || '')
      .replace(/^\[(AI:\s*(Antigravity|Gemini))\]\s*/i, '')
      .trim();
    if (this.requestEl) {
      if (cleanNote || task.dueDate) {
        this.requestEl.classList.remove('hidden');
        this.requestEl.innerHTML = `
          <div class="ai-result-req-label"><i data-lucide="clipboard-list"></i><span>Yêu cầu công việc</span>${task.dueDate ? `<span class="ai-result-due tabular">Hạn: ${escapeHtml(formatDateVN(task.dueDate))}</span>` : ''}</div>
          ${cleanNote ? `<p class="ai-result-req-text">${escapeHtml(cleanNote)}</p>` : ''}
        `;
      } else {
        this.requestEl.classList.add('hidden');
        this.requestEl.innerHTML = '';
      }
    }

    if (this.bodyEl) {
      if (running) {
        this.bodyEl.innerHTML = `
          <div class="ai-result-empty">
            <i data-lucide="loader-2" class="spin"></i>
            <span>Linh Nhi đang phân tích và thực hiện công việc này. Kết quả sẽ hiển thị ngay khi hoàn thành…</span>
          </div>
        `;
      } else if (hasResult) {
        renderRichBotContent(this.bodyEl, task.aiResult, {
          onToast: (msg, type) => showToast(msg, type),
        });
      } else {
        this.bodyEl.innerHTML = `
          <div class="ai-result-empty">
            <i data-lucide="sparkles"></i>
            <span>Chưa có nội dung kết quả lưu trong hồ sơ. Bạn có thể bấm <strong>Chạy lại Linh Nhi</strong> hoặc <strong>Trao đổi thêm</strong> bên dưới.</span>
          </div>
        `;
      }
    }

    if (this.retryBtn) {
      const showRetry = !running && (task.aiAssignee === 'gemini' || isError);
      this.retryBtn.classList.toggle('hidden', !showRetry);
    }
    if (this.copyBtn) this.copyBtn.disabled = !hasResult || running;
    if (this.downloadBtn) this.downloadBtn.disabled = !hasResult || running;
  }

  close() {
    if (!this.overlay) return;
    this.overlay.classList.add('hidden');
    this.onVisibilityChange(false);
  }
}
