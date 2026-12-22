/**
 * VIFUSOFT 3D Operational Hub — Hybrid Voice + AI Jobs Assistant (Ctrl+K)
 * Control Plane:
 * - Customizable assistant name (default: "Elon Musk") via inline rename bar, Settings, or voice/chat.
 * - Tier 1 local instant engine (0đ): stats, briefings, overdue checks, navigation, task CRUD.
 * - Execution Plane bridge (`AI_Jobs`): heavy tasks (video guide, PDF export, @2x capture, KB build)
 *   are queued safely via preview card for Antigravity / Local Worker execution.
 * - Voice integration: Push-to-talk Mic button + optional hands-free wake word ("Elon Musk").
 */

import {
  AI_JOB_STATUS_LABELS,
  AI_JOB_TYPES,
  GEMINI_MODELS,
  PILLARS,
  PILLAR_MAP,
  formatCurrencyVND,
  formatDateVN,
  formatNumber,
  isTaskOverdue,
  normalizeVN,
} from './config.js';
import { buildMorningBriefing, escapeHtml, refreshIcons, showToast } from './ui.js';

function detectPillarId(textNorm) {
  if (/xuong|san pham|product|lab|pdf|ton_kho|bao_tri|so_thu_chi|san_xuat/.test(textNorm)) return 'product_lab';
  if (/media|noi dung|truyen thong|youtube|facebook|tiktok|video|views?/.test(textNorm)) return 'media_hub';
  if (/ban hang|don hang|sales|order|doanh thu|vifusoft\.com/.test(textNorm)) return 'sales_orders';
  if (/ban quyen|license|key|kich hoat|gia han/.test(textNorm)) return 'license_center';
  if (/cskh|chatbot|bot|ticket|khach hang|ho tro/.test(textNorm)) return 'cskh_chatbot';
  if (/tai chinh|finance|chi phi|backup|sao luu|ten mien|hosting|ai tool/.test(textNorm)) return 'finance_ops';
  return null;
}

function detectTargetApp(text) {
  const upper = String(text || '').toUpperCase().replace(/\s+/g, '_');
  const codes = ['TON_KHO_V2', 'BAO_TRI_TB', 'SO_THU_CHI', 'SAN_XUAT_GON', 'TON_KHO'];
  for (const code of codes) {
    if (upper.includes(code)) return code;
  }
  const norm = normalizeVN(text);
  if (/ton kho\s*v?2|ton kho phien ban 2/.test(norm)) return 'TON_KHO_V2';
  if (/ton kho/.test(norm)) return 'TON_KHO';
  if (/bao tri/.test(norm)) return 'BAO_TRI_TB';
  if (/so thu chi|thu chi/.test(norm)) return 'SO_THU_CHI';
  if (/san xuat/.test(norm)) return 'SAN_XUAT_GON';
  return 'VIFUSOFT';
}

function detectAiJobIntent(rawText) {
  const norm = normalizeVN(rawText);
  let jobType = null;
  if (/(tao|dung|quay|lam|xuat)\s+video|video huong dan|video demo/.test(norm)) {
    jobType = 'video_guide';
  } else if (/(xuat|tao|bien dich|lam)\s+pdf|tai lieu pdf/.test(norm)) {
    jobType = 'export_pdf';
  } else if (/chup anh|chup man hinh|@2x|screenshot/.test(norm)) {
    jobType = 'capture_screens';
  } else if (/cap nhat kb|build kb|tao chatbot_kb|knowledge base/.test(norm)) {
    jobType = 'build_kb';
  } else if (/giao ai|chay worker|antigravity|ai_jobs|ai job/.test(norm)) {
    jobType = 'custom_ai';
  }
  if (!jobType) return null;
  return {
    jobType,
    targetApp: detectTargetApp(rawText),
    title: String(rawText).trim(),
  };
}

function formatJobTime(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
    });
  } catch {
    return String(iso).slice(0, 16);
  }
}

export class AssistantModal {
  constructor({
    getDashboard,
    getMode,
    getAssistantName,
    getGeminiStatus,
    getGeminiModel,
    onSelectGeminiModel,
    onOpenSettings,
    onRenameAssistant,
    onOpenPillar,
    onSwitchView,
    onToggleTheme,
    onOpenMatrix,
    onCreateTask,
    onUpdateTaskStatus,
    onCreateAiJob,
    onUpdateAiJob,
    onAskLiveGemini,
    voiceController,
    onVisibilityChange,
  }) {
    this.getDashboard = getDashboard;
    this.getMode = getMode;
    this.getAssistantName = getAssistantName || (() => 'Elon Musk');
    this.getGeminiStatus = getGeminiStatus || (() => ({ active: false, label: 'Cục bộ 0đ' }));
    this.getGeminiModel = getGeminiModel || (() => 'gemini-2.5-flash');
    this.onSelectGeminiModel = onSelectGeminiModel || (() => {});
    this.onOpenSettings = onOpenSettings || (() => {});
    this.onRenameAssistant = onRenameAssistant || (() => {});
    this.onOpenPillar = onOpenPillar;
    this.onSwitchView = onSwitchView;
    this.onToggleTheme = onToggleTheme;
    this.onOpenMatrix = onOpenMatrix;
    this.onCreateTask = onCreateTask;
    this.onUpdateTaskStatus = onUpdateTaskStatus;
    this.onCreateAiJob = onCreateAiJob;
    this.onUpdateAiJob = onUpdateAiJob;
    this.onAskLiveGemini = onAskLiveGemini;
    this.voiceController = voiceController || null;
    this.onVisibilityChange = onVisibilityChange || (() => {});

    this.fab = document.getElementById('assistant-fab');
    this.fabLabel = document.getElementById('assistant-fab-label');
    this.fabJobsDot = document.getElementById('assistant-fab-jobs-dot');
    this.voiceFab = document.getElementById('assistant-voice-fab');

    this.overlay = document.getElementById('assistant-modal');
    this.modalNameEl = document.getElementById('assistant-modal-name');
    this.enginePillEl = document.getElementById('assistant-engine-pill');
    this.wakePillEl = document.getElementById('assistant-wake-pill');
    this.clearBtn = document.getElementById('assistant-clear-btn');
    this.closeBtn = document.getElementById('assistant-close-btn');

    this.renameBtn = document.getElementById('assistant-rename-btn');
    this.renameRow = document.getElementById('assistant-rename-row');
    this.renameInput = document.getElementById('assistant-rename-input');
    this.renameSaveBtn = document.getElementById('assistant-rename-save-btn');
    this.renameCancelBtn = document.getElementById('assistant-rename-cancel-btn');

    this.tabChat = document.getElementById('assistant-tab-chat');
    this.tabJobs = document.getElementById('assistant-tab-jobs');
    this.jobsCountEl = document.getElementById('assistant-jobs-count');
    this.panelChat = document.getElementById('assistant-panel-chat');
    this.panelJobs = document.getElementById('assistant-panel-jobs');
    this.jobsListEl = document.getElementById('assistant-jobs-list');
    this.modelSelect = document.getElementById('assistant-model-select');

    this.messagesEl = document.getElementById('assistant-messages');
    this.voiceBannerEl = document.getElementById('assistant-voice-banner');
    this.voiceBannerTextEl = document.getElementById('assistant-voice-banner-text');
    this.form = document.getElementById('assistant-form');
    this.input = document.getElementById('assistant-input');
    this.micBtn = document.getElementById('assistant-mic-btn');
    this.sendBtn = document.getElementById('assistant-send-btn');

    this.activeTab = 'chat';
    this.history = [];
    this.initialized = false;
    this._initModelSelect();
    this._bindEvents();
    this.syncAssistantName(this.getAssistantName());
    this.syncEngineBadge();
  }

  _initModelSelect() {
    if (!this.modelSelect) return;
    this.modelSelect.innerHTML = GEMINI_MODELS.map(
      (m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.label)}</option>`
    ).join('');
    this.modelSelect.value = this.getGeminiModel();
    this.modelSelect.addEventListener('change', () => {
      this.onSelectGeminiModel(this.modelSelect.value);
      this.syncEngineBadge();
    });
  }

  _bindEvents() {
    this.fab?.addEventListener('click', () => this.open('', 'chat'));
    this.voiceFab?.addEventListener('click', () => this.triggerVoiceFromFab());
    this.clearBtn?.addEventListener('click', () => this.resetHistory());
    this.closeBtn?.addEventListener('click', () => this.close());
    this.overlay?.addEventListener('click', (e) => {
      if (e.target === this.overlay) this.close();
    });

    // Inline rename bar
    this.renameBtn?.addEventListener('click', () => this._toggleRenameBar(true));
    this.renameCancelBtn?.addEventListener('click', () => this._toggleRenameBar(false));
    this.renameSaveBtn?.addEventListener('click', () => this._commitInlineRename());
    this.renameInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        this._commitInlineRename();
      } else if (e.key === 'Escape') {
        e.stopPropagation();
        this._toggleRenameBar(false);
      }
    });

    // Tabs
    this.tabChat?.addEventListener('click', () => this.switchTab('chat'));
    this.tabJobs?.addEventListener('click', () => this.switchTab('jobs'));

    // Quick-action chips
    document.querySelectorAll('[data-assistant-prompt]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const prompt = chip.getAttribute('data-assistant-prompt') || '';
        if (prompt) {
          this.switchTab('chat');
          this.handleUserMessage(prompt);
        }
      });
    });

    // Push-to-talk Mic button inside modal
    this.micBtn?.addEventListener('click', () => {
      if (!this.voiceController) return;
      if (this.voiceController.mode === 'command') {
        this.voiceController.stopCommand();
      } else {
        this.switchTab('chat');
        this.voiceController.startCommand();
      }
    });

    // Chat submit
    this.form?.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = this.input.value.trim();
      if (!text) return;
      this.input.value = '';
      this.handleUserMessage(text);
    });
  }

  _toggleRenameBar(open) {
    if (!this.renameRow) return;
    this.renameRow.classList.toggle('hidden', !open);
    if (open && this.renameInput) {
      this.renameInput.value = this.getAssistantName();
      setTimeout(() => {
        this.renameInput.focus();
        this.renameInput.select();
      }, 20);
    }
  }

  _commitInlineRename() {
    const next = String(this.renameInput?.value || '').trim();
    if (!next) {
      showToast('Vui lòng nhập tên trợ lý AI.', 'error');
      return;
    }
    this.onRenameAssistant(next);
    this._toggleRenameBar(false);
    this._appendBot(`Từ giờ bạn có thể gọi tôi là "${next}".`);
  }

  syncAssistantName(name) {
    const clean = String(name || 'Elon Musk').trim() || 'Elon Musk';
    if (this.fabLabel) this.fabLabel.textContent = clean;
    if (this.modalNameEl) this.modalNameEl.textContent = clean;
    if (this.input) this.input.placeholder = `Hỏi ${clean}, gõ lệnh, hoặc nhấn Micro…`;
    if (this.fab) this.fab.title = `Mở trợ lý ${clean} (Ctrl+K)`;
    if (this.voiceFab) this.voiceFab.title = `Gọi ${clean} bằng giọng nói`;
  }

  syncEngineBadge() {
    if (!this.enginePillEl) return;
    const status = this.getGeminiStatus() || { active: false, label: 'Cục bộ 0đ' };
    if (status.active) {
      const mObj = GEMINI_MODELS.find((m) => m.id === this.getGeminiModel());
      this.enginePillEl.textContent = mObj ? mObj.label : status.label;
    } else {
      this.enginePillEl.textContent = status.label;
    }
    if (this.modelSelect) {
      this.modelSelect.value = this.getGeminiModel();
    }
    this.enginePillEl.classList.toggle('is-gemini', Boolean(status.active));
  }

  _getWelcomeText() {
    const name = this.getAssistantName();
    return `Em là ${name} — trợ lý điều hành VIFUSOFT.\nAnh có thể nhấn nút Micro để ra lệnh bằng giọng nói, hỏi nhanh, tạo việc, hoặc giao tác vụ nặng sang Hàng đợi AI Jobs cho Antigravity xử lý ạ.`;
  }

  resetHistory() {
    this.history = [];
    if (this.messagesEl) {
      this.messagesEl.innerHTML = '';
    }
    this.initialized = false;
    if (this.isOpen()) {
      this._appendBot(this._getWelcomeText());
      this.initialized = true;
    }
  }

  _pushHistory(role, text) {
    const clean = String(text || '').trim();
    if (!clean) return;
    this.history.push({ role: role === 'model' ? 'model' : 'user', text: clean });
    if (this.history.length > 10) {
      this.history = this.history.slice(-10);
    }
  }

  _appendTyping() {
    const el = document.createElement('div');
    el.className = 'chat-msg is-bot is-typing';
    el.innerHTML = `<span class="typing-dots"><span></span><span></span><span></span></span><span>${escapeHtml(this.getAssistantName())} đang suy nghĩ…</span>`;
    this.messagesEl.appendChild(el);
    this._scrollBottom();
    return el;
  }

  _buildPreviewFromGeminiAction(action) {
    if (!action || !action.type) return { previewAction: null, quickButton: null };
    if (action.type === 'openPillar' && PILLAR_MAP[action.pillarId]) {
      const p = PILLAR_MAP[action.pillarId];
      return {
        previewAction: null,
        quickButton: {
          label: `Mở ${p.shortName}`,
          icon: p.icon || 'arrow-right',
          onClick: () => {
            this.close();
            this.onOpenPillar(p.id);
          },
        },
      };
    }
    if (action.type === 'switchView') {
      const v = action.view === 'kanban' ? 'kanban' : '3d';
      return {
        previewAction: null,
        quickButton: {
          label: v === 'kanban' ? 'Mở Bảng Kanban' : 'Về Không Gian 3D',
          icon: v === 'kanban' ? 'kanban' : 'orbit',
          onClick: () => {
            this.close();
            this.onSwitchView(v);
          },
        },
      };
    }
    if (action.type === 'createAiJob' && action.title) {
      const jobPayload = {
        jobType: AI_JOB_TYPES[action.jobType] ? action.jobType : 'custom_ai',
        targetApp: action.targetApp || 'VIFUSOFT',
        title: String(action.title).trim(),
      };
      const typeLabel = AI_JOB_TYPES[jobPayload.jobType] || jobPayload.jobType;
      return {
        quickButton: null,
        previewAction: {
          heading: 'Đề xuất đẩy vào hàng đợi AI_Jobs',
          detail: `Loại: ${typeLabel} • Sản phẩm: ${jobPayload.targetApp} • Yêu cầu: "${jobPayload.title}"`,
          confirmLabel: 'Đẩy vào hàng đợi AI_Jobs',
          doneText: `Đã đẩy job "${jobPayload.title}" vào hàng đợi AI_Jobs.`,
          execute: () => this.onCreateAiJob(jobPayload),
          afterButton: {
            label: 'Xem Hàng đợi AI Jobs',
            icon: 'cpu',
            onClick: () => this.switchTab('jobs'),
          },
        },
      };
    }
    if (action.type === 'updateTaskStatus' && action.taskId) {
      const target = (this.getDashboard()?.tasks || []).find(
        (t) => String(t.id).toUpperCase() === String(action.taskId).toUpperCase()
      );
      if (!target) return { previewAction: null, quickButton: null };
      const st = ['todo', 'in_progress', 'done'].includes(action.status) ? action.status : 'done';
      const stLbl = st === 'done' ? 'Hoàn thành' : st === 'in_progress' ? 'Đang thực hiện' : 'Chờ xử lý';
      return {
        quickButton: null,
        previewAction: {
          heading: `Xác nhận cập nhật ${target.id}`,
          detail: `${target.title} → ${stLbl}`,
          doneText: `Đã cập nhật ${target.id} sang "${stLbl}".`,
          execute: () => this.onUpdateTaskStatus(target.id, st),
        },
      };
    }
    if (action.type === 'createTask' && action.title) {
      const pillarId = PILLAR_MAP[action.pillarId] ? action.pillarId : 'product_lab';
      const pillarName = PILLAR_MAP[pillarId].name;
      return {
        quickButton: null,
        previewAction: {
          heading: `Đề xuất từ ${this.getAssistantName()} (Gemini)`,
          detail: `"${action.title}" • Phòng ban: ${pillarName}`,
          doneText: `Đã tạo tác vụ "${action.title}" trong ${pillarName}.`,
          execute: () =>
            this.onCreateTask({
              pillarId,
              title: String(action.title).trim(),
              status: 'todo',
              priority: ['high', 'medium', 'low'].includes(action.priority) ? action.priority : 'medium',
              dueDate: action.dueDate || '',
              note: action.note || `Tạo qua ${this.getAssistantName()} (Gemini)`,
            }),
        },
      };
    }
    return { previewAction: null, quickButton: null };
  }

  syncVoiceState(mode) {
    const isCmd = mode === 'command';
    const isWake = mode === 'wake';
    this.voiceFab?.classList.toggle('is-listening', isCmd);
    this.voiceFab?.classList.toggle('is-wake-active', isWake);
    this.micBtn?.classList.toggle('is-listening', isCmd);
    this.voiceBannerEl?.classList.toggle('hidden', !isCmd);
    if (this.voiceBannerTextEl && isCmd && !this.voiceBannerTextEl.dataset.hasInterim) {
      this.voiceBannerTextEl.textContent = `Đang lắng nghe… Hãy nói lệnh cho ${this.getAssistantName()}`;
    }
    if (this.wakePillEl) {
      if (isCmd) {
        this.wakePillEl.textContent = 'Đang nghe';
        this.wakePillEl.className = 'assistant-wake-pill is-listening';
      } else if (isWake) {
        this.wakePillEl.textContent = 'Wake Voice';
        this.wakePillEl.className = 'assistant-wake-pill is-wake';
      } else {
        this.wakePillEl.textContent = '';
        this.wakePillEl.className = 'assistant-wake-pill hidden';
      }
    }
  }

  setInterimTranscript(text) {
    if (!this.voiceBannerTextEl) return;
    if (text) {
      this.voiceBannerTextEl.dataset.hasInterim = '1';
      this.voiceBannerTextEl.textContent = text;
    } else {
      delete this.voiceBannerTextEl.dataset.hasInterim;
      this.voiceBannerTextEl.textContent = `Đang lắng nghe… Hãy nói lệnh cho ${this.getAssistantName()}`;
    }
  }

  triggerVoiceFromFab() {
    this.open('', 'chat');
    if (!this.voiceController) return;
    if (this.voiceController.mode === 'command') {
      this.voiceController.stopCommand();
    } else {
      this.voiceController.startCommand();
    }
  }

  switchTab(tab) {
    this.activeTab = tab === 'jobs' ? 'jobs' : 'chat';
    const isChat = this.activeTab === 'chat';
    this.tabChat?.classList.toggle('active', isChat);
    this.tabChat?.setAttribute('aria-selected', String(isChat));
    this.tabJobs?.classList.toggle('active', !isChat);
    this.tabJobs?.setAttribute('aria-selected', String(!isChat));
    this.panelChat?.classList.toggle('hidden', !isChat);
    this.panelJobs?.classList.toggle('hidden', isChat);
    if (!isChat) {
      this.renderJobs();
    }
  }

  isOpen() {
    return this.overlay && !this.overlay.classList.contains('hidden');
  }

  open(initialPrompt = '', tab = 'chat', opts = {}) {
    if (!this.overlay) return;
    if (!this.initialized) {
      this._appendBot(this._getWelcomeText());
      this.initialized = true;
    }
    this._toggleRenameBar(false);
    this.syncEngineBadge();
    this.overlay.classList.remove('hidden');
    this.switchTab(tab);
    this.renderJobs();
    this.onVisibilityChange(true);
    refreshIcons(this.overlay);
    if (tab === 'chat' && !opts.skipFocus) {
      setTimeout(() => this.input?.focus(), 60);
    }
    if (initialPrompt) {
      this.switchTab('chat');
      this.handleUserMessage(initialPrompt, opts);
    }
  }

  close() {
    if (!this.overlay) return;
    this._toggleRenameBar(false);
    this.voiceController?.stopCommand();
    this.overlay.classList.add('hidden');
    this.onVisibilityChange(false);
  }

  renderJobs() {
    const jobs = this.getDashboard()?.aiJobs || [];
    const activeCount = jobs.filter((j) => j.status === 'pending' || j.status === 'running').length;

    if (this.jobsCountEl) {
      this.jobsCountEl.textContent = String(activeCount);
      this.jobsCountEl.classList.toggle('hidden', activeCount === 0);
    }
    if (this.fabJobsDot) {
      this.fabJobsDot.textContent = String(activeCount);
      this.fabJobsDot.classList.toggle('hidden', activeCount === 0);
    }
    if (!this.jobsListEl) return;

    if (!jobs.length) {
      this.jobsListEl.innerHTML = `<div class="ai-jobs-empty"><i data-lucide="cpu"></i><span>Chưa có job nào trong hàng đợi AI_Jobs.</span></div>`;
      refreshIcons(this.jobsListEl);
      return;
    }

    const isDemo = this.getMode() === 'demo';
    this.jobsListEl.innerHTML = jobs
      .map((job) => {
        const typeLabel = AI_JOB_TYPES[job.jobType] || job.jobType || 'AI Job';
        const statusLabel = AI_JOB_STATUS_LABELS[job.status] || job.status;
        const canAct = job.status === 'pending' || job.status === 'running';
        const resultLink =
          job.status === 'done' && job.resultUrl
            ? `<a href="${escapeHtml(job.resultUrl)}" target="_blank" rel="noopener" class="btn btn-primary btn-sm">
                 <i data-lucide="external-link"></i><span>Mở kết quả</span>
               </a>`
            : '';
        const simulateBtn =
          isDemo && canAct
            ? `<button type="button" class="btn btn-glass btn-sm" data-job-simulate="${escapeHtml(job.id)}" data-job-target="${escapeHtml(job.targetApp || 'VIFUSOFT')}">
                 <i data-lucide="check-circle-2"></i><span>Mô phỏng Worker xong</span>
               </button>`
            : '';
        const cancelBtn = canAct
          ? `<button type="button" class="btn btn-glass btn-sm" data-job-cancel="${escapeHtml(job.id)}">
               <i data-lucide="x-circle"></i><span>Hủy job</span>
             </button>`
          : '';

        return `
          <div class="ai-job-card">
            <div class="ai-job-top">
              <div class="ai-job-meta">
                <span class="ai-job-id tabular">${escapeHtml(job.id)}</span>
                <span class="mini-tag">${escapeHtml(typeLabel)}</span>
                <span class="app-code-chip">${escapeHtml(job.targetApp || 'VIFUSOFT')}</span>
              </div>
              <span class="job-status-pill job-status-${escapeHtml(job.status)}">${escapeHtml(statusLabel)}</span>
            </div>
            <div class="ai-job-title">${escapeHtml(job.title)}</div>
            <div class="ai-job-foot">
              <span class="ai-job-time tabular">${escapeHtml(formatJobTime(job.updatedAt || job.createdAt))}</span>
              <div class="ai-job-actions">
                ${resultLink}
                ${simulateBtn}
                ${cancelBtn}
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    this.jobsListEl.querySelectorAll('[data-job-simulate]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.jobSimulate;
        const target = String(btn.dataset.jobTarget || 'vifusoft').toLowerCase();
        this.onUpdateAiJob(id, {
          status: 'done',
          resultUrl: `https://vifusoft.com/#demo-result-${encodeURIComponent(target)}`,
        });
      });
    });

    this.jobsListEl.querySelectorAll('[data-job-cancel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.onUpdateAiJob(btn.dataset.jobCancel, { status: 'cancelled' });
      });
    });

    refreshIcons(this.jobsListEl);
  }

  _scrollBottom() {
    if (this.messagesEl) {
      this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
    }
  }

  _appendUser(text, fromVoice = false) {
    const el = document.createElement('div');
    el.className = 'chat-msg is-user';
    if (fromVoice) {
      el.innerHTML = `<span class="chat-voice-tag"><i data-lucide="mic"></i></span><span>${escapeHtml(text)}</span>`;
      refreshIcons(el);
    } else {
      el.textContent = text;
    }
    this.messagesEl.appendChild(el);
    this._scrollBottom();
  }

  _appendBot(text, { copyText = '', previewAction = null, quickButton = null, speak = false } = {}) {
    const el = document.createElement('div');
    el.className = 'chat-msg is-bot';
    const body = document.createElement('div');
    body.textContent = text;
    el.appendChild(body);

    if (copyText || quickButton) {
      const actions = document.createElement('div');
      actions.className = 'chat-msg-actions';
      if (copyText) {
        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'btn btn-glass btn-sm';
        copyBtn.innerHTML = '<i data-lucide="copy"></i><span>Sao chép báo cáo</span>';
        copyBtn.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(copyText);
            showToast('Đã sao chép Báo cáo đầu ngày.', 'success');
          } catch {
            showToast('Không truy cập được clipboard trên trình duyệt.', 'error');
          }
        });
        actions.appendChild(copyBtn);
      }
      if (quickButton) {
        const qb = document.createElement('button');
        qb.type = 'button';
        qb.className = 'btn btn-primary btn-sm';
        qb.innerHTML = `<i data-lucide="${escapeHtml(quickButton.icon || 'arrow-right')}"></i><span>${escapeHtml(quickButton.label)}</span>`;
        qb.addEventListener('click', quickButton.onClick);
        actions.appendChild(qb);
      }
      el.appendChild(actions);
    }

    if (previewAction) {
      const card = document.createElement('div');
      card.className = 'assistant-preview-card';
      card.innerHTML = `
        <div class="assistant-preview-title">
          <i data-lucide="shield-check"></i>
          <span>${escapeHtml(previewAction.heading)}</span>
        </div>
        <div class="assistant-preview-detail">${escapeHtml(previewAction.detail)}</div>
      `;
      const btnRow = document.createElement('div');
      btnRow.className = 'chat-msg-actions';

      const confirmBtn = document.createElement('button');
      confirmBtn.type = 'button';
      confirmBtn.className = 'btn btn-primary btn-sm';
      confirmBtn.innerHTML = `<i data-lucide="check"></i><span>${escapeHtml(previewAction.confirmLabel || 'Xác nhận thực hiện')}</span>`;

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'btn btn-glass btn-sm';
      cancelBtn.innerHTML = '<span>Hủy</span>';

      confirmBtn.addEventListener('click', async () => {
        confirmBtn.disabled = true;
        cancelBtn.disabled = true;
        try {
          await previewAction.execute();
          card.innerHTML = `<div class="assistant-preview-title"><i data-lucide="check-circle-2"></i><span>Đã thực thi thành công</span></div><div class="assistant-preview-detail">${escapeHtml(previewAction.doneText)}</div>`;
          if (previewAction.afterButton) {
            const afterRow = document.createElement('div');
            afterRow.className = 'chat-msg-actions';
            const ab = document.createElement('button');
            ab.type = 'button';
            ab.className = 'btn btn-glass btn-sm';
            ab.innerHTML = `<i data-lucide="${escapeHtml(previewAction.afterButton.icon || 'list')}"></i><span>${escapeHtml(previewAction.afterButton.label)}</span>`;
            ab.addEventListener('click', previewAction.afterButton.onClick);
            afterRow.appendChild(ab);
            card.appendChild(afterRow);
          }
          refreshIcons(card);
        } catch (err) {
          confirmBtn.disabled = false;
          cancelBtn.disabled = false;
          showToast(err.message || 'Không thực hiện được lệnh.', 'error');
        }
      });

      cancelBtn.addEventListener('click', () => {
        card.innerHTML = `<div class="assistant-preview-detail">Đã hủy thao tác.</div>`;
      });

      btnRow.appendChild(confirmBtn);
      btnRow.appendChild(cancelBtn);
      card.appendChild(btnRow);
      el.appendChild(card);
    }

    this.messagesEl.appendChild(el);
    refreshIcons(el);
    this._scrollBottom();
    if (speak && this.voiceController) {
      this.voiceController.speak(text);
    }
  }

  async handleUserMessage(rawText, { fromVoice = false } = {}) {
    const text = String(rawText || '').trim();
    if (!text) return;
    this._appendUser(text, fromVoice);

    const dashboard = this.getDashboard();
    if (!dashboard) {
      this._appendBot('Chưa có dữ liệu bảng điều hành. Hãy đăng nhập hoặc mở chế độ Demo.', { speak: fromVoice });
      return;
    }

    const norm = normalizeVN(text);
    const tasks = dashboard.tasks || [];
    const m = dashboard.metrics || {};

    // 0. Natural-language Rename intent
    const renameMatch = text.match(/(?:đổi tên trợ lý thành|doi ten tro ly thanh|đổi tên thành|doi ten thanh|đặt tên trợ lý là|dat ten tro ly la|gọi bạn là|goi ban la)\s+(.+)/i);
    if (renameMatch) {
      const nextName = renameMatch[1].replace(/[.!?"']+$/g, '').trim();
      if (nextName) {
        this.onRenameAssistant(nextName);
        this._appendBot(`Đã đổi tên trợ lý thành "${nextName}". Bạn có thể nhấn nút Micro hoặc gọi "${nextName}" bất cứ lúc nào.`, { speak: fromVoice });
        return;
      }
    }

    // 1. Instant UI & control commands (0ms local)
    if (/mo kanban|sang kanban|bang kanban/.test(norm)) {
      this.close();
      this.onSwitchView('kanban');
      showToast('Đã chuyển sang Bảng Kanban.', 'info');
      return;
    }
    if (/ve 3d|mo 3d|khong gian 3d/.test(norm)) {
      this.close();
      this.onSwitchView('3d');
      showToast('Đã trở về Không Gian 3D.', 'info');
      return;
    }
    if (/hang doi|ai jobs?|mo jobs/.test(norm)) {
      this.switchTab('jobs');
      return;
    }
    if (/ma tran|vong doi|release matrix/.test(norm)) {
      this.close();
      this.onOpenMatrix();
      return;
    }
    if (/chuyen sang|nen sang|light mode|ngan ha sang/.test(norm)) {
      this.onToggleTheme('light');
      this._appendBot('Đã chuyển sang giao diện Ngân hà Sáng.', { speak: fromVoice });
      return;
    }
    if (/chuyen toi|nen toi|dark mode|ngan ha toi/.test(norm)) {
      this.onToggleTheme('dark');
      this._appendBot('Đã chuyển sang giao diện Ngân hà Tối.', { speak: fromVoice });
      return;
    }

    // 1b. Exact Morning Briefing command works instantly with Copy button
    if (/^bao cao dau ngay$|^bao cao sang$|^briefing$/.test(norm)) {
      const briefing = buildMorningBriefing(dashboard);
      this._appendBot(briefing, { copyText: briefing, speak: fromVoice });
      return;
    }

    // 1c. When REAL Gemini 2.5 Flash is active, route all natural questions & commands straight to Gemini!
    const geminiStatus = this.getGeminiStatus();
    if (geminiStatus?.active && typeof this.onAskLiveGemini === 'function') {
      const typingEl = this._appendTyping();
      this.sendBtn.disabled = true;
      try {
        const res = await this.onAskLiveGemini(text, {
          assistantName: this.getAssistantName(),
          model: this.getGeminiModel(),
          history: this.history.slice(-8),
          dashboardSnapshot: dashboard,
        });
        typingEl.remove();
        if (res && res.ok) {
          this._pushHistory('user', text);
          this._pushHistory('model', res.reply || '');
          const { previewAction, quickButton } = this._buildPreviewFromGeminiAction(res.suggestedAction);
          this._appendBot(res.reply || 'Gemini chưa trả về phản hồi.', {
            previewAction,
            quickButton,
            speak: fromVoice,
          });
          return;
        }
        this._appendBot(
          `Không gọi được Gemini (${res?.message || 'Lỗi không xác định'}). Đang thử trả lời bằng bộ quy tắc cục bộ…`,
          { speak: false }
        );
      } catch (err) {
        typingEl.remove();
        this._appendBot(
          `Lỗi kết nối Gemini: ${err.message}. Bạn kiểm tra lại API Key trong Cài đặt hoặc Apps Script.`,
          {
            speak: fromVoice,
            quickButton: {
              label: 'Mở Cài đặt Gemini',
              icon: 'settings',
              onClick: () => {
                this.close();
                this.onOpenSettings();
              },
            },
          }
        );
        return;
      } finally {
        this.sendBtn.disabled = false;
      }
    }

    // 2. Execution Plane: Heavy Antigravity / Local Worker jobs -> AI_Jobs queue (local fallback)
    const aiJobIntent = detectAiJobIntent(text);
    if (aiJobIntent) {
      const typeLabel = AI_JOB_TYPES[aiJobIntent.jobType] || aiJobIntent.jobType;
      this._appendBot(
        'Đây là tác vụ xử lý nặng. Hub (Control Plane) sẽ không chạy trực tiếp trên trình duyệt mà đẩy yêu cầu vào hàng đợi AI_Jobs để Antigravity / Local Worker nhận và xử lý:',
        {
          speak: fromVoice,
          previewAction: {
            heading: 'Đề xuất tạo Job trong AI_Jobs',
            detail: `Loại: ${typeLabel} • Sản phẩm: ${aiJobIntent.targetApp} • Yêu cầu: "${aiJobIntent.title}"`,
            confirmLabel: 'Đẩy vào hàng đợi AI_Jobs',
            doneText: `Đã đẩy job "${aiJobIntent.title}" vào hàng đợi AI_Jobs (Chờ Worker).`,
            execute: () => this.onCreateAiJob(aiJobIntent),
            afterButton: {
              label: 'Xem Hàng đợi AI Jobs',
              icon: 'cpu',
              onClick: () => this.switchTab('jobs'),
            },
          },
        }
      );
      return;
    }

    // 3. Action: Complete task by ID
    const completeMatch = text.match(/(?:hoàn thành|hoan thanh|xong|đóng|dong)\s+(TK-\d+)/i);
    if (completeMatch) {
      const taskId = completeMatch[1].toUpperCase();
      const target = tasks.find((t) => String(t.id).toUpperCase() === taskId);
      if (!target) {
        this._appendBot(`Không tìm thấy tác vụ mã ${taskId} trong hệ thống.`, { speak: fromVoice });
        return;
      }
      this._appendBot('Tôi đã chuẩn bị thay đổi trạng thái. Vui lòng xác nhận trước khi cập nhật:', {
        speak: fromVoice,
        previewAction: {
          heading: 'Xác nhận hoàn thành tác vụ',
          detail: `${target.id}: ${target.title} → Hoàn thành`,
          doneText: `Đã đánh dấu hoàn thành ${target.id}.`,
          execute: () => this.onUpdateTaskStatus(target.id, 'done'),
        },
      });
      return;
    }

    // 4. Action: Create normal operational task
    const createMatch = text.match(/^(?:tạo việc|tao viec|thêm việc|them viec|tạo tác vụ|tao tac vu)\s+(.+)/i);
    if (createMatch) {
      let rawPayload = createMatch[1].trim();
      let pillarId = 'product_lab';
      const forMatch = rawPayload.match(/\s+(?:cho|ở|o|tại|tai|thuộc|thuoc)\s+(.+)$/i);
      if (forMatch) {
        const guessed = detectPillarId(normalizeVN(forMatch[1]));
        if (guessed) {
          pillarId = guessed;
          rawPayload = rawPayload.slice(0, forMatch.index).trim();
        }
      } else {
        const guessed = detectPillarId(normalizeVN(rawPayload));
        if (guessed) pillarId = guessed;
      }
      const cleanTitle = rawPayload.replace(/^[:\-]\s*/, '').trim() || 'Tác vụ điều hành mới';
      const pillarName = PILLAR_MAP[pillarId]?.name || pillarId;
      this._appendBot('Kiểm tra nội dung tác vụ mới trước khi ghi vào hệ thống:', {
        speak: fromVoice,
        previewAction: {
          heading: 'Xem trước tác vụ mới',
          detail: `"${cleanTitle}" • Phòng ban: ${pillarName} • Trạng thái: Chờ xử lý`,
          doneText: `Đã tạo tác vụ "${cleanTitle}" trong ${pillarName}.`,
          execute: () =>
            this.onCreateTask({
              pillarId,
              title: cleanTitle,
              status: 'todo',
              priority: 'medium',
              dueDate: '',
              note: `Tạo qua trợ lý ${this.getAssistantName()}`,
            }),
        },
      });
      return;
    }

    // 5. Morning Daily Briefing
    if (/bao cao dau ngay|tong hop ngay|briefing|bao cao sang/.test(norm)) {
      const briefing = buildMorningBriefing(dashboard);
      this._appendBot(briefing, { copyText: briefing, speak: fromVoice });
      return;
    }

    // 6. Overdue tasks query
    if (/tre han|qua han|chua xong|can uu tien|khan cap/.test(norm)) {
      const overdue = tasks.filter(isTaskOverdue);
      if (!overdue.length) {
        this._appendBot('Tuyệt vời! Hiện không có tác vụ nào bị trễ hạn.', { speak: fromVoice });
        return;
      }
      const lines = overdue.map((t) => `• ${t.id} [${PILLAR_MAP[t.pillarId]?.shortName || t.pillarId}]: ${t.title} (Hạn: ${formatDateVN(t.dueDate)})`);
      this._appendBot(`Hiện có ${overdue.length} tác vụ trễ hạn cần ưu tiên:\n${lines.join('\n')}`, { speak: fromVoice });
      return;
    }

    // 7. Revenue & License summary
    if (/doanh thu|don hang|ban quyen|license|key/.test(norm)) {
      const s = m.sales_orders || {};
      const l = m.license_center || {};
      const target = Number(s.monthlyRevenueTarget) || 80000000;
      const pct = Math.min(999, Math.round(((Number(s.revenueMonth) || 0) / target) * 100));
      this._appendBot(
        `Tóm tắt Bán hàng & Bản quyền:\n• Doanh thu tháng: ${formatCurrencyVND(s.revenueMonth || 0)} (${pct}% mục tiêu ${formatCurrencyVND(target)})\n• App bán được: ${formatNumber(s.appsSold || 0)} • Đơn chờ: ${formatNumber(s.pendingOrders || 0)}\n• Key đang hoạt động: ${formatNumber(l.activeKeys || 0)}/${formatNumber(l.totalKeysIssued || 0)}\n• Key sắp hết hạn (15 ngày): ${formatNumber(l.expiringSoon || 0)} • Lỗi kích hoạt: ${formatNumber(l.activationErrors || 0)}`,
        { speak: fromVoice }
      );
      return;
    }

    // 8. Media views query
    if (/views?|luot xem|youtube|facebook|tiktok|truyen thong/.test(norm)) {
      const md = m.media_hub || {};
      const total = (Number(md.youtubeViews) || 0) + (Number(md.facebookViews) || 0) + (Number(md.tiktokViews) || 0);
      this._appendBot(
        `Thống kê Media Hub:\n• Tổng lượt xem đa kênh: ${formatNumber(total)}\n• TikTok: ${formatNumber(md.tiktokViews || 0)}\n• YouTube: ${formatNumber(md.youtubeViews || 0)}\n• Facebook: ${formatNumber(md.facebookViews || 0)}\n• Video demo: ${formatNumber(md.demoVideos || 0)} • Bài lên lịch: ${formatNumber(md.scheduledPosts || 0)}`,
        { speak: fromVoice }
      );
      return;
    }

    // 9. CSKH & Chatbot query
    if (/cskh|chatbot|ticket|hoi bot/.test(norm)) {
      const c = m.cskh_chatbot || {};
      this._appendBot(
        `Tình trạng CSKH & Chatbot:\n• Lượt hỏi bot: ${formatNumber(c.totalInquiries || 0)}\n• Tỷ lệ tự giải quyết: ${Number(c.botResolvedRate || 0).toFixed(1)}%\n• Ticket cần admin xử lý: ${formatNumber(c.adminTickets || 0)}\n• Phản hồi TB: ${formatNumber(c.avgReplyMinutes || 0)} phút`,
        { speak: fromVoice }
      );
      return;
    }

    // 10. Navigate directly to department ("xem <phòng ban>")
    const openMatch = /^xem\s+/.test(norm);
    const guessedPillar = detectPillarId(norm);
    if (openMatch && guessedPillar) {
      this.close();
      this.onOpenPillar(guessedPillar);
      return;
    }

    // Fallback help in Demo mode (without Gemini key)
    const pillarNames = PILLARS.map((p) => p.shortName).join(', ');
    this._appendBot(
      `Hiện ${this.getAssistantName()} đang chạy ở chế độ Cục bộ 0đ (chưa gắn Gemini API Key nên chỉ hiểu một số lệnh mẫu như: "Tạo video TON_KHO_V2", "Việc trễ hạn", "Báo cáo đầu ngày", "Doanh thu & Key", "xem Media Hub").\n\nĐể hỏi đáp thông minh tự nhiên mọi câu hỏi bằng Gemini 2.5 Flash thật, hãy gắn key trong Cài đặt hoặc cấu hình setupGeminiApiKey() trên Apps Script. (${pillarNames})`,
      {
        speak: fromVoice,
        quickButton: {
          label: 'Mở Cài đặt kết nối Gemini',
          icon: 'sparkles',
          onClick: () => {
            this.close();
            this.onOpenSettings();
          },
        },
      }
    );
  }
}
