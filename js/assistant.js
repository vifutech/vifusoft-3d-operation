/**
 * VIFUSOFT 3D Operational Hub — Linh Nhi Chat Studio (Gemini Free Tier)
 * Features:
 * - Fixed single persona: "Linh Nhi" (xưng "em", gọi "anh", concise, professional, warm)
 * - Priority #1: App operational data (6 pillars) FIRST; Priority #2: General Gemini intelligence
 * - Multi-conversation history sidebar (create, switch, inline rename, delete, drag-resize width)
 * - Resizable floating window on desktop (8 edge/corner handles + maximize/restore)
 * - Fullscreen chat & slide-over history drawer on mobile (<= 768px)
 * - Multimodal file attachments (images, PDF, text/code/CSV/JSON) + drag-and-drop + clipboard paste
 * - Rich Markdown, sanitized SVG diagrams, live SVG charts, PNG/SVG export, downloadable docs
 * - Verified Free Tier Gemini model selector + live probe button
 * - Push-to-talk & optional Wake Voice integration
 */

import {
  ASSISTANT_NAME,
  GEMINI_MODELS,
  PILLARS,
  PILLAR_MAP,
  STORAGE_KEYS,
  formatCurrencyVND,
  formatDateVN,
  formatNumber,
  isTaskOverdue,
  normalizeVN,
} from './config.js?v=25';
import { buildMorningBriefing, escapeHtml, refreshIcons, showToast } from './ui.js?v=25';
import { formatBytes, renderRichBotContent } from './chatRenderer.js?v=25';

const MAX_ATTACHMENTS = 4;
const MAX_INLINE_BYTES = 4 * 1024 * 1024; // 4 MB
const MAX_TEXT_BYTES = 120 * 1024; // 120 KB
const MAX_STORED_CONVS = 30;
const MAX_STORED_MSGS_PER_CONV = 40;

function makeId(prefix = 'conv') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function detectPillarId(textNorm) {
  if (/xuong|san pham|product|lab|pdf|ton_kho|bao_tri|so_thu_chi|san_xuat/.test(textNorm)) return 'product_lab';
  if (/media|noi dung|truyen thong|youtube|facebook|tiktok|video|views?/.test(textNorm)) return 'media_hub';
  if (/ban hang|don hang|sales|order|doanh thu|vifusoft\.com/.test(textNorm)) return 'sales_orders';
  if (/ban quyen|license|key|kich hoat|gia han/.test(textNorm)) return 'license_center';
  if (/cskh|chatbot|bot|ticket|khach hang|ho tro/.test(textNorm)) return 'cskh_chatbot';
  if (/tai chinh|finance|chi phi|backup|sao luu|ten mien|hosting|ai tool/.test(textNorm)) return 'finance_ops';
  return null;
}

function formatConvTime(ts) {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
  } catch {
    return '';
  }
}

function readFileAsAttachment(file) {
  return new Promise((resolve, reject) => {
    const name = file.name || 'tep-dinh-kem';
    const mime = file.type || '';
    const ext = (name.split('.').pop() || '').toLowerCase();
    const isImage = mime.startsWith('image/');
    const isPdf = mime === 'application/pdf' || ext === 'pdf';

    if (isImage || isPdf) {
      if (file.size > MAX_INLINE_BYTES) {
        return reject(new Error(`Tệp "${name}" vượt quá 4 MB.`));
      }
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        const comma = dataUrl.indexOf(',');
        const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : '';
        resolve({
          id: makeId('att'),
          name,
          size: file.size,
          mimeType: isPdf ? 'application/pdf' : mime || 'image/png',
          kind: 'inline',
          data: base64,
          previewUrl: isImage ? dataUrl : '',
        });
      };
      reader.onerror = () => reject(new Error(`Không đọc được tệp "${name}".`));
      reader.readAsDataURL(file);
      return;
    }

    if (file.size > MAX_TEXT_BYTES) {
      return reject(new Error(`Tệp văn bản "${name}" vượt quá 120 KB.`));
    }
    const reader = new FileReader();
    reader.onload = () => {
      resolve({
        id: makeId('att'),
        name,
        size: file.size,
        mimeType: mime || 'text/plain',
        kind: 'text',
        data: String(reader.result || ''),
        previewUrl: '',
      });
    };
    reader.onerror = () => reject(new Error(`Không đọc được tệp "${name}".`));
    reader.readAsText(file, 'utf-8');
  });
}

function buildLocalWelcomeText() {
  return `Em là **${ASSISTANT_NAME}** — trợ lý điều hành VIFUSOFT.\nAnh có thể nhắn tin, đính kèm ảnh/tệp, nhấn nút **Micro** để ra lệnh bằng giọng nói, hoặc nhờ em vẽ **biểu đồ**, **sơ đồ SVG** và tạo **file tài liệu** tải về máy ạ.`;
}

function loadSavedModels() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.VERIFIED_MODELS);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0 && parsed.every((m) => m && m.id)) {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

export class AssistantModal {
  constructor({
    getDashboard,
    getMode,
    getGeminiStatus,
    getGeminiModel,
    onSelectGeminiModel,
    onOpenSettings,
    onOpenPillar,
    onSwitchView,
    onToggleTheme,
    onOpenMatrix,
    onCreateTask,
    onUpdateTaskStatus,
    onAskLiveGemini,
    onProbeModels,
    onConfirmDelete,
    voiceController,
    onVisibilityChange,
  }) {
    this.getDashboard = getDashboard;
    this.getMode = getMode;
    this.getGeminiStatus = getGeminiStatus || (() => ({ active: false, label: 'Cục bộ 0đ' }));
    this.getGeminiModel = getGeminiModel || (() => GEMINI_MODELS[0].id);
    this.onSelectGeminiModel = onSelectGeminiModel || (() => {});
    this.onOpenSettings = onOpenSettings || (() => {});
    this.onOpenPillar = onOpenPillar;
    this.onSwitchView = onSwitchView;
    this.onToggleTheme = onToggleTheme;
    this.onOpenMatrix = onOpenMatrix;
    this.onCreateTask = onCreateTask;
    this.onUpdateTaskStatus = onUpdateTaskStatus;
    this.onAskLiveGemini = onAskLiveGemini;
    this.onProbeModels = onProbeModels || null;
    this.onConfirmDelete = onConfirmDelete || null;
    this.voiceController = voiceController || null;
    this.onVisibilityChange = onVisibilityChange || (() => {});

    // DOM refs
    this.fab = document.getElementById('assistant-fab');
    this.voiceFab = document.getElementById('assistant-voice-fab');
    this.overlay = document.getElementById('assistant-modal');
    this.card = document.getElementById('assistant-studio-card');
    this.enginePillEl = document.getElementById('assistant-engine-pill');
    this.wakePillEl = document.getElementById('assistant-wake-pill');
    this.maximizeBtn = document.getElementById('assistant-maximize-btn');
    this.closeBtn = document.getElementById('assistant-close-btn');

    this.sidebar = document.getElementById('chat-sidebar');
    this.sidebarBackdrop = document.getElementById('chat-sidebar-backdrop');
    this.sidebarResizer = document.getElementById('chat-sidebar-resizer');
    this.sidebarToggleBtn = document.getElementById('chat-sidebar-toggle-btn');
    this.sidebarCloseMobileBtn = document.getElementById('chat-sidebar-close-mobile');
    this.newConvBtn = document.getElementById('chat-new-conv-btn');
    this.convListEl = document.getElementById('chat-conv-list');

    this.modelSelect = document.getElementById('assistant-model-select');

    this.messagesEl = document.getElementById('assistant-messages');
    this.voiceBannerEl = document.getElementById('assistant-voice-banner');
    this.voiceBannerTextEl = document.getElementById('assistant-voice-banner-text');

    this.attachmentsBar = document.getElementById('assistant-attachments-bar');
    this.fileInput = document.getElementById('assistant-file-input');
    this.attachBtn = document.getElementById('assistant-attach-btn');
    this.form = document.getElementById('assistant-form');
    this.input = document.getElementById('assistant-input');
    this.micBtn = document.getElementById('assistant-mic-btn');
    this.sendBtn = document.getElementById('assistant-send-btn');

    // State
    this.models = loadSavedModels() || [...GEMINI_MODELS];
    this.conversations = [];
    this.activeConvId = null;
    this.renamingConvId = null;
    this.pendingAttachments = [];
    this.isMaximized = false;
    this.sidebarCollapsedDesktop = false;
    this.isBusy = false;

    this._loadConversations();
    this._restoreLayout();
    this._renderModelOptions();
    this._bindEvents();
    this._bindWindowResize();
    this._bindSidebarResize();
    this._renderSidebar();
    this._renderActiveMessages();
    this.syncEngineBadge();
  }

  _isMobile() {
    return window.innerWidth <= 768;
  }

  _loadConversations() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.CHAT_CONVERSATIONS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.list) && parsed.list.length) {
          this.conversations = parsed.list;
          this.activeConvId = parsed.activeId && this.conversations.some((c) => c.id === parsed.activeId)
            ? parsed.activeId
            : this.conversations[0].id;
          return;
        }
      }
    } catch {
      // ignore corrupted storage
    }
    this.conversations = [this._createFreshConversation('Cuộc trò chuyện mới')];
    this.activeConvId = this.conversations[0].id;
  }

  _createFreshConversation(title = 'Cuộc trò chuyện mới') {
    const now = Date.now();
    return {
      id: makeId('conv'),
      title,
      createdAt: now,
      updatedAt: now,
      messages: [
        {
          id: makeId('msg'),
          role: 'bot',
          text: buildLocalWelcomeText(),
          ts: now,
        },
      ],
    };
  }

  _saveConversations() {
    try {
      const trimmed = this.conversations.slice(0, MAX_STORED_CONVS).map((c) => ({
        id: c.id,
        title: c.title,
        taskId: c.taskId || null,
        taskMode: c.taskMode || null,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
        messages: (c.messages || []).slice(-MAX_STORED_MSGS_PER_CONV).map((m) => ({
          id: m.id,
          role: m.role,
          text: m.text,
          ts: m.ts,
          fromVoice: Boolean(m.fromVoice),
          attachments: (m.attachments || []).map((a) => ({
            name: a.name,
            size: a.size,
            mimeType: a.mimeType,
            kind: a.kind,
            // Avoid bloating localStorage with large base64 data
            previewUrl: a.kind === 'inline' && a.previewUrl && a.previewUrl.length < 40000 ? a.previewUrl : '',
          })),
        })),
      }));
      localStorage.setItem(
        STORAGE_KEYS.CHAT_CONVERSATIONS,
        JSON.stringify({ activeId: this.activeConvId, list: trimmed })
      );
    } catch {
      // Fallback: save without image previews if quota exceeded (keep taskId/taskMode!)
      try {
        const lean = this.conversations.slice(0, 15).map((c) => ({
          id: c.id,
          title: c.title,
          taskId: c.taskId || null,
          taskMode: c.taskMode || null,
          createdAt: c.createdAt,
          updatedAt: c.updatedAt,
          messages: (c.messages || []).slice(-20).map((m) => ({
            id: m.id,
            role: m.role,
            text: m.text,
            ts: m.ts,
          })),
        }));
        localStorage.setItem(
          STORAGE_KEYS.CHAT_CONVERSATIONS,
          JSON.stringify({ activeId: this.activeConvId, list: lean })
        );
      } catch {
        // Ignore completely full storage
      }
    }
  }

  _getActiveConv() {
    let conv = this.conversations.find((c) => c.id === this.activeConvId);
    if (!conv) {
      conv = this._createFreshConversation();
      this.conversations.unshift(conv);
      this.activeConvId = conv.id;
    }
    return conv;
  }

  _renderModelOptions() {
    if (!this.modelSelect) return;
    this.modelSelect.innerHTML = this.models
      .map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.label || m.id)}</option>`)
      .join('');
    const cur = this.getGeminiModel();
    if (this.models.some((m) => m.id === cur)) {
      this.modelSelect.value = cur;
    } else if (this.models[0]) {
      this.modelSelect.value = this.models[0].id;
      this.onSelectGeminiModel(this.models[0].id);
    }
  }

  applyVerifiedModels(list = []) {
    if (!Array.isArray(list) || !list.length) return;
    const byId = new Map();
    list.forEach((m) => {
      if (m && m.id) byId.set(m.id, m);
    });
    // Ensure curated Free Tier models are never lost if API discovery returned only 1 item
    if (byId.size < 2) {
      GEMINI_MODELS.forEach((m) => {
        if (!byId.has(m.id)) byId.set(m.id, m);
      });
    }
    this.models = Array.from(byId.values());
    try {
      localStorage.setItem(STORAGE_KEYS.VERIFIED_MODELS, JSON.stringify(this.models));
    } catch {
      // ignore
    }
    this._renderModelOptions();
    this.syncEngineBadge();
  }

  async runProbeModels({ silent = true } = {}) {
    if (!this.onProbeModels) return null;
    try {
      const res = await this.onProbeModels();
      if (res && res.ok && Array.isArray(res.available) && res.available.length > 0) {
        this.applyVerifiedModels(res.available);
        return res;
      }
      if (!silent) {
        showToast(res?.message || 'Chưa gắn Gemini API Key để kiểm tra model.', 'info');
      }
      return res;
    } catch (err) {
      if (!silent) showToast(err.message || 'Không kiểm tra được model Gemini.', 'error');
      return null;
    }
  }

  _bindEvents() {
    this.fab?.addEventListener('click', () => this.open());
    this.voiceFab?.addEventListener('click', () => this.triggerVoiceFromFab());
    this.closeBtn?.addEventListener('click', () => this.close());
    this.overlay?.addEventListener('click', (e) => {
      if (e.target === this.overlay && !this._isMobile()) this.close();
    });

    this.maximizeBtn?.addEventListener('click', () => this._toggleMaximize());

    // Sidebar controls
    this.newConvBtn?.addEventListener('click', () => this.createNewConversation());
    this.sidebarToggleBtn?.addEventListener('click', () => this._toggleSidebar());
    this.sidebarCloseMobileBtn?.addEventListener('click', () => this._setMobileSidebarOpen(false));
    this.sidebarBackdrop?.addEventListener('click', () => this._setMobileSidebarOpen(false));

    // Model selector
    this.modelSelect?.addEventListener('change', () => {
      this.onSelectGeminiModel(this.modelSelect.value);
      this.syncEngineBadge();
    });

    // File attachments
    this.attachBtn?.addEventListener('click', () => this.fileInput?.click());
    this.fileInput?.addEventListener('change', async () => {
      if (this.fileInput.files?.length) {
        await this._addFiles(Array.from(this.fileInput.files));
      }
      this.fileInput.value = '';
    });

    // Drag & Drop files onto chat pane
    const mainPane = this.card?.querySelector('.assistant-main-pane');
    if (mainPane) {
      mainPane.addEventListener('dragover', (e) => {
        if (e.dataTransfer?.types?.includes('Files')) {
          e.preventDefault();
          mainPane.classList.add('is-drag-over');
        }
      });
      mainPane.addEventListener('dragleave', () => mainPane.classList.remove('is-drag-over'));
      mainPane.addEventListener('drop', async (e) => {
        mainPane.classList.remove('is-drag-over');
        if (e.dataTransfer?.files?.length) {
          e.preventDefault();
          await this._addFiles(Array.from(e.dataTransfer.files));
        }
      });
    }

    // Paste images from clipboard
    this.input?.addEventListener('paste', async (e) => {
      const items = Array.from(e.clipboardData?.items || []);
      const files = items
        .filter((it) => it.kind === 'file')
        .map((it) => it.getAsFile())
        .filter(Boolean);
      if (files.length) {
        e.preventDefault();
        await this._addFiles(files);
      }
    });

    // Auto-grow textarea + Enter to send
    this.input?.addEventListener('input', () => {
      this.input.style.height = 'auto';
      const nextH = Math.min(130, Math.max(40, this.input.scrollHeight));
      this.input.style.height = `${nextH}px`;
      this.input.style.overflowY = this.input.scrollHeight > 130 ? 'auto' : 'hidden';
    });
    this.input?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        this.form?.requestSubmit();
      }
    });

    // Push-to-talk Mic
    this.micBtn?.addEventListener('click', () => {
      if (!this.voiceController) return;
      if (this.voiceController.mode === 'command') {
        this.voiceController.stopCommand();
      } else {
        this.voiceController.startCommand();
      }
    });

    // Submit message
    this.form?.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = (this.input?.value || '').trim();
      if (!text && !this.pendingAttachments.length) return;
      const attachments = [...this.pendingAttachments];
      this.pendingAttachments = [];
      this._renderAttachmentsBar();
      if (this.input) {
        this.input.value = '';
        this.input.style.height = 'auto';
      }
      this.handleUserMessage(text, { attachments });
    });

    window.addEventListener('resize', () => {
      if (this._isMobile()) {
        this.card?.classList.remove('is-maximized');
        if (this.card) {
          this.card.style.left = '';
          this.card.style.top = '';
          this.card.style.width = '';
          this.card.style.height = '';
        }
      } else {
        this._setMobileSidebarOpen(false);
        this._clampWindowToViewport();
      }
    });
  }

  _restoreLayout() {
    try {
      const sw = Number(localStorage.getItem(STORAGE_KEYS.CHAT_SIDEBAR_W));
      if (Number.isFinite(sw) && sw >= 168 && sw <= 400 && this.sidebar) {
        this.sidebar.style.width = `${sw}px`;
      }
      if (!this._isMobile()) {
        const rawRect = localStorage.getItem(STORAGE_KEYS.CHAT_WIN_RECT);
        if (rawRect && this.card) {
          const r = JSON.parse(rawRect);
          if (r.width >= 560 && r.height >= 420) {
            this.card.style.position = 'fixed';
            this.card.style.width = `${r.width}px`;
            this.card.style.height = `${r.height}px`;
            this.card.style.left = `${r.left}px`;
            this.card.style.top = `${r.top}px`;
            this._clampWindowToViewport();
          }
        }
      }
    } catch {
      // ignore
    }
  }

  _clampWindowToViewport() {
    if (!this.card || this._isMobile() || this.isMaximized) return;
    if (!this.card.style.width) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const w = Math.min(vw - 24, Math.max(560, this.card.offsetWidth || 920));
    const h = Math.min(vh - 24, Math.max(420, this.card.offsetHeight || 640));
    const left = Math.min(vw - w - 12, Math.max(12, parseFloat(this.card.style.left) || (vw - w) / 2));
    const top = Math.min(vh - h - 12, Math.max(12, parseFloat(this.card.style.top) || (vh - h) / 2));
    this.card.style.width = `${w}px`;
    this.card.style.height = `${h}px`;
    this.card.style.left = `${left}px`;
    this.card.style.top = `${top}px`;
  }

  _toggleMaximize() {
    if (!this.card || this._isMobile()) return;
    this.isMaximized = !this.isMaximized;
    this.card.classList.toggle('is-maximized', this.isMaximized);
    if (this.maximizeBtn) {
      this.maximizeBtn.innerHTML = `<i data-lucide="${this.isMaximized ? 'minimize-2' : 'maximize-2'}"></i>`;
      this.maximizeBtn.title = this.isMaximized ? 'Thu nhỏ lại kích thước trước' : 'Phóng to toàn màn hình';
      refreshIcons(this.maximizeBtn);
    }
    if (!this.isMaximized) {
      this._clampWindowToViewport();
    }
  }

  _bindWindowResize() {
    if (!this.card) return;
    const handles = this.card.querySelectorAll('.chat-resize-handle');
    handles.forEach((handle) => {
      handle.addEventListener('pointerdown', (e) => {
        if (this._isMobile() || this.isMaximized) return;
        e.preventDefault();
        const dir = handle.dataset.resize || 'se';
        const rect = this.card.getBoundingClientRect();
        const startX = e.clientX;
        const startY = e.clientY;
        const minW = 560;
        const minH = 420;
        const vw = window.innerWidth;
        const vh = window.innerHeight;

        this.card.style.position = 'fixed';
        this.card.style.left = `${rect.left}px`;
        this.card.style.top = `${rect.top}px`;
        this.card.style.width = `${rect.width}px`;
        this.card.style.height = `${rect.height}px`;
        this.card.style.margin = '0';
        this.card.classList.add('is-resizing');

        const onMove = (ev) => {
          const dx = ev.clientX - startX;
          const dy = ev.clientY - startY;
          let left = rect.left;
          let top = rect.top;
          let width = rect.width;
          let height = rect.height;

          if (dir.includes('e')) width = Math.min(vw - left - 8, Math.max(minW, rect.width + dx));
          if (dir.includes('s')) height = Math.min(vh - top - 8, Math.max(minH, rect.height + dy));
          if (dir.includes('w')) {
            const nextW = Math.min(rect.right - 8, Math.max(minW, rect.width - dx));
            left = rect.right - nextW;
            width = nextW;
          }
          if (dir.includes('n')) {
            const nextH = Math.min(rect.bottom - 8, Math.max(minH, rect.height - dy));
            top = rect.bottom - nextH;
            height = nextH;
          }

          this.card.style.left = `${left}px`;
          this.card.style.top = `${top}px`;
          this.card.style.width = `${width}px`;
          this.card.style.height = `${height}px`;
        };

        const onUp = () => {
          this.card.classList.remove('is-resizing');
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          try {
            const finalRect = this.card.getBoundingClientRect();
            localStorage.setItem(
              STORAGE_KEYS.CHAT_WIN_RECT,
              JSON.stringify({
                left: Math.round(finalRect.left),
                top: Math.round(finalRect.top),
                width: Math.round(finalRect.width),
                height: Math.round(finalRect.height),
              })
            );
          } catch {
            // ignore
          }
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      });
    });
  }

  _bindSidebarResize() {
    if (!this.sidebarResizer || !this.sidebar) return;
    this.sidebarResizer.addEventListener('pointerdown', (e) => {
      if (this._isMobile() || this.sidebarCollapsedDesktop) return;
      e.preventDefault();
      const startX = e.clientX;
      const startW = this.sidebar.getBoundingClientRect().width;
      this.sidebarResizer.classList.add('is-dragging');

      const onMove = (ev) => {
        const nextW = Math.min(400, Math.max(168, startW + (ev.clientX - startX)));
        this.sidebar.style.width = `${nextW}px`;
      };

      const onUp = () => {
        this.sidebarResizer.classList.remove('is-dragging');
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        try {
          const w = Math.round(this.sidebar.getBoundingClientRect().width);
          localStorage.setItem(STORAGE_KEYS.CHAT_SIDEBAR_W, String(w));
        } catch {
          // ignore
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    });
  }

  _toggleSidebar() {
    if (this._isMobile()) {
      const open = !this.sidebar?.classList.contains('mobile-open');
      this._setMobileSidebarOpen(open);
    } else {
      this.sidebarCollapsedDesktop = !this.sidebarCollapsedDesktop;
      this.card?.classList.toggle('is-sidebar-collapsed', this.sidebarCollapsedDesktop);
    }
  }

  _setMobileSidebarOpen(open) {
    this.sidebar?.classList.toggle('mobile-open', Boolean(open));
    this.sidebarBackdrop?.classList.toggle('hidden', !open);
  }

  async _addFiles(files) {
    const remaining = MAX_ATTACHMENTS - this.pendingAttachments.length;
    if (remaining <= 0) {
      showToast(`Tối đa ${MAX_ATTACHMENTS} tệp đính kèm mỗi tin nhắn.`, 'error');
      return;
    }
    const batch = files.slice(0, remaining);
    for (const file of batch) {
      try {
        const att = await readFileAsAttachment(file);
        this.pendingAttachments.push(att);
      } catch (err) {
        showToast(err.message || 'Không đính kèm được tệp.', 'error');
      }
    }
    this._renderAttachmentsBar();
  }

  _renderAttachmentsBar() {
    if (!this.attachmentsBar) return;
    if (!this.pendingAttachments.length) {
      this.attachmentsBar.classList.add('hidden');
      this.attachmentsBar.innerHTML = '';
      return;
    }
    this.attachmentsBar.classList.remove('hidden');
    this.attachmentsBar.innerHTML = '';
    this.pendingAttachments.forEach((att) => {
      const chip = document.createElement('div');
      chip.className = 'chat-att-chip';
      if (att.previewUrl) {
        const img = document.createElement('img');
        img.src = att.previewUrl;
        img.alt = att.name;
        img.className = 'chat-att-thumb';
        chip.appendChild(img);
      } else {
        const ico = document.createElement('span');
        ico.className = 'chat-att-icon';
        ico.innerHTML = '<i data-lucide="file-text"></i>';
        chip.appendChild(ico);
      }
      const meta = document.createElement('span');
      meta.className = 'chat-att-meta';
      meta.innerHTML = `<span class="chat-att-name">${escapeHtml(att.name)}</span><span class="chat-att-size tabular">${formatBytes(att.size)}</span>`;
      chip.appendChild(meta);

      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'chat-att-remove';
      rm.setAttribute('aria-label', `Xóa ${att.name}`);
      rm.innerHTML = '<i data-lucide="x"></i>';
      rm.addEventListener('click', () => {
        this.pendingAttachments = this.pendingAttachments.filter((x) => x.id !== att.id);
        this._renderAttachmentsBar();
      });
      chip.appendChild(rm);
      this.attachmentsBar.appendChild(chip);
    });
    refreshIcons(this.attachmentsBar);
  }

  createNewConversation() {
    const top = this.conversations[0];
    const isTopEmpty =
      top &&
      !top.taskId &&
      top.title === 'Cuộc trò chuyện mới' &&
      !(top.messages || []).some((m) => m.role === 'user');
    if (isTopEmpty) {
      this.activeConvId = top.id;
    } else {
      const conv = this._createFreshConversation('Cuộc trò chuyện mới');
      this.conversations.unshift(conv);
      this.activeConvId = conv.id;
    }
    this.renamingConvId = null;
    this._saveConversations();
    this._renderSidebar();
    this._renderActiveMessages();
    if (this._isMobile()) this._setMobileSidebarOpen(false);
    setTimeout(() => this.input?.focus(), 60);
  }

  switchConversation(convId) {
    if (!this.conversations.some((c) => c.id === convId)) return;
    this.activeConvId = convId;
    this.renamingConvId = null;
    this._saveConversations();
    this._renderSidebar();
    this._renderActiveMessages();
    if (this._isMobile()) this._setMobileSidebarOpen(false);
  }

  async deleteConversation(convId) {
    const target = this.conversations.find((c) => c.id === convId);
    if (!target) return;
    if (typeof this.onConfirmDelete === 'function') {
      const ok = await this.onConfirmDelete({
        title: 'Xóa cuộc hội thoại',
        description: 'Toàn bộ tin nhắn trong đoạn hội thoại này sẽ bị xóa khỏi trình duyệt.',
        detail: target.title,
        confirmText: 'Xóa hội thoại',
      });
      if (!ok) return;
    }
    this.conversations = this.conversations.filter((c) => c.id !== convId);
    if (!this.conversations.length) {
      const fresh = this._createFreshConversation();
      this.conversations.push(fresh);
      this.activeConvId = fresh.id;
    } else if (this.activeConvId === convId) {
      this.activeConvId = this.conversations[0].id;
    }
    this._saveConversations();
    this._renderSidebar();
    this._renderActiveMessages();
    showToast('Đã xóa cuộc hội thoại.', 'info');
  }

  _startRenameConv(convId) {
    this.renamingConvId = convId;
    this._renderSidebar();
    const inp = this.convListEl?.querySelector('.chat-conv-rename-input');
    if (inp) {
      inp.focus();
      inp.select();
    }
  }

  _commitRenameConv(convId, nextTitle) {
    const clean = String(nextTitle || '').trim();
    const conv = this.conversations.find((c) => c.id === convId);
    if (conv && clean) {
      conv.title = clean.slice(0, 64);
      conv.updatedAt = Date.now();
      this._saveConversations();
    }
    this.renamingConvId = null;
    this._renderSidebar();
  }

  _renderSidebar() {
    if (!this.convListEl) return;
    this.convListEl.innerHTML = '';

    this.conversations.forEach((conv) => {
      const item = document.createElement('div');
      item.className = `chat-conv-item${conv.id === this.activeConvId ? ' is-active' : ''}`;

      if (this.renamingConvId === conv.id) {
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.className = 'glass-input chat-conv-rename-input';
        inp.value = conv.title;
        inp.maxLength = 64;
        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'chat-conv-act-btn';
        saveBtn.title = 'Lưu tên';
        saveBtn.innerHTML = '<i data-lucide="check"></i>';
        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'chat-conv-act-btn';
        cancelBtn.title = 'Hủy';
        cancelBtn.innerHTML = '<i data-lucide="x"></i>';

        inp.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            this._commitRenameConv(conv.id, inp.value);
          } else if (e.key === 'Escape') {
            e.stopPropagation();
            this.renamingConvId = null;
            this._renderSidebar();
          }
        });
        saveBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this._commitRenameConv(conv.id, inp.value);
        });
        cancelBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.renamingConvId = null;
          this._renderSidebar();
        });
        item.append(inp, saveBtn, cancelBtn);
      } else {
        const mainBtn = document.createElement('button');
        mainBtn.type = 'button';
        mainBtn.className = 'chat-conv-select';
        mainBtn.innerHTML = `
          <span class="chat-conv-title">${escapeHtml(conv.title)}</span>
          <span class="chat-conv-time tabular">${escapeHtml(formatConvTime(conv.updatedAt || conv.createdAt))}</span>
        `;
        mainBtn.addEventListener('click', () => this.switchConversation(conv.id));

        const actions = document.createElement('div');
        actions.className = 'chat-conv-actions';
        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'chat-conv-act-btn';
        editBtn.title = 'Đổi tên hội thoại';
        editBtn.setAttribute('aria-label', 'Đổi tên hội thoại');
        editBtn.innerHTML = '<i data-lucide="pencil"></i>';
        editBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this._startRenameConv(conv.id);
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'chat-conv-act-btn is-danger';
        delBtn.title = 'Xóa hội thoại';
        delBtn.setAttribute('aria-label', 'Xóa hội thoại');
        delBtn.innerHTML = '<i data-lucide="trash-2"></i>';
        delBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.deleteConversation(conv.id);
        });
        actions.append(editBtn, delBtn);
        item.append(mainBtn, actions);
      }

      this.convListEl.appendChild(item);
    });

    refreshIcons(this.convListEl);
  }

  _renderActiveMessages() {
    if (!this.messagesEl) return;
    this.messagesEl.innerHTML = '';
    const conv = this._getActiveConv();
    (conv.messages || []).forEach((msg) => {
      if (msg.role === 'user') {
        this._renderUserBubble(msg);
      } else {
        this._renderBotBubble(msg.text, { speak: false });
      }
    });
    this._scrollBottom();
  }

  resetHistory() {
    this.createNewConversation();
  }

  syncEngineBadge() {
    const status = this.getGeminiStatus() || { active: false, label: 'Cục bộ 0đ' };
    if (this.enginePillEl) {
      // Hide redundant badge when Gemini is active since the compact model selector sits right beside Linh Nhi
      this.enginePillEl.classList.toggle('hidden', Boolean(status.active));
      this.enginePillEl.textContent = status.label;
      this.enginePillEl.classList.toggle('is-gemini', Boolean(status.active));
    }
    if (this.modelSelect) {
      this.modelSelect.classList.toggle('hidden', !status.active && !this.models.length);
      if (this.models.some((m) => m.id === this.getGeminiModel())) {
        this.modelSelect.value = this.getGeminiModel();
      }
    }
  }

  syncVoiceState(mode) {
    const isCmd = mode === 'command';
    const isWake = mode === 'wake';
    this.voiceFab?.classList.toggle('is-listening', isCmd);
    this.voiceFab?.classList.toggle('is-wake-active', isWake);
    this.micBtn?.classList.toggle('is-listening', isCmd);
    this.voiceBannerEl?.classList.toggle('hidden', !isCmd);
    if (this.voiceBannerTextEl && isCmd && !this.voiceBannerTextEl.dataset.hasInterim) {
      this.voiceBannerTextEl.textContent = `Đang lắng nghe… Anh cứ nói lệnh cho ${ASSISTANT_NAME} nhé`;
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
      this.voiceBannerTextEl.textContent = `Đang lắng nghe… Anh cứ nói lệnh cho ${ASSISTANT_NAME} nhé`;
    }
  }

  triggerVoiceFromFab() {
    this.open('');
    if (!this.voiceController) return;
    if (this.voiceController.mode === 'command') {
      this.voiceController.stopCommand();
    } else {
      this.voiceController.startCommand();
    }
  }

  isOpen() {
    return this.overlay && !this.overlay.classList.contains('hidden');
  }

  syncTaskConversations(tasks, mode = 'live') {
    if (!Array.isArray(tasks)) return;
    const liveIds = new Set(tasks.map((t) => String(t.id || '').trim()).filter(Boolean));
    const prevLen = this.conversations.length;
    this.conversations = this.conversations.filter((conv) => {
      if (!conv || !conv.taskId) return true;
      const belongsToMode = !conv.taskMode || conv.taskMode === mode;
      if (!belongsToMode) return true;
      return liveIds.has(String(conv.taskId));
    });
    if (this.conversations.length === prevLen) return;

    if (!this.conversations.length) {
      const fresh = this._createFreshConversation();
      this.conversations.push(fresh);
      this.activeConvId = fresh.id;
    } else if (!this.conversations.some((c) => c.id === this.activeConvId)) {
      this.activeConvId = this.conversations[0].id;
    }
    this._saveConversations();
    this._renderSidebar();
    this._renderActiveMessages();
  }

  openWithTaskContext(task, { mode = 'live' } = {}) {
    if (!task) return;
    let conv = this.conversations.find((c) => c.taskId && c.taskId === task.id && (!c.taskMode || c.taskMode === mode));
    const pillarName = PILLAR_MAP[task.pillarId]?.name || task.pillarId || '';
    const cleanNote = String(task.note || '')
      .replace(/^\[(AI:\s*(Antigravity|Gemini))\]\s*/i, '')
      .trim();
    const userIntro = [
      `Công việc: **${task.title}**`,
      pillarName ? `Phòng ban: ${pillarName}` : '',
      task.dueDate ? `Hạn hoàn thành: ${formatDateVN(task.dueDate)}` : '',
      cleanNote ? `Yêu cầu chi tiết: ${cleanNote}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    if (!conv) {
      const cleanTitle = `[Việc] ${String(task.title || 'Công việc').trim()}`;
      conv = this._createFreshConversation(cleanTitle.slice(0, 64));
      conv.taskId = task.id;
      conv.taskMode = mode;
      conv.messages.push({
        id: makeId('msg'),
        role: 'user',
        text: userIntro,
        ts: Date.now() - 1000,
      });
      if (task.aiResult && !String(task.aiResult).startsWith('[Lỗi tự động xử lý]')) {
        conv.messages.push({
          id: makeId('msg'),
          role: 'bot',
          text: String(task.aiResult),
          ts: Date.now(),
        });
      }
      conv.updatedAt = Date.now();
      this.conversations.unshift(conv);
    } else if (task.aiResult && !String(task.aiResult).startsWith('[Lỗi tự động xử lý]')) {
      conv.taskMode = conv.taskMode || mode;
      const latestText = String(task.aiResult);
      const lastMsg = (conv.messages || [])[conv.messages.length - 1];
      if (!lastMsg || lastMsg.role !== 'bot' || lastMsg.text !== latestText) {
        const hasExact = (conv.messages || []).some((m) => m.role === 'bot' && m.text === latestText);
        if (!hasExact) {
          conv.messages.push({
            id: makeId('msg'),
            role: 'bot',
            text: latestText,
            ts: Date.now(),
          });
          conv.updatedAt = Date.now();
        }
      }
    }
    this.activeConvId = conv.id;
    this.renamingConvId = null;
    this._saveConversations();
    this.open('');
    this._scrollBottom();
  }

  open(initialPrompt = '', opts = {}) {
    if (!this.overlay) return;
    this.syncEngineBadge();
    this._renderSidebar();
    this._renderActiveMessages();
    this._setMobileSidebarOpen(false);
    this.overlay.classList.remove('hidden');
    this.onVisibilityChange(true);
    refreshIcons(this.overlay);
    if (!this._isMobile()) {
      this._clampWindowToViewport();
    }
    if (!opts.skipFocus && !this._isMobile()) {
      setTimeout(() => this.input?.focus(), 60);
    }
    if (initialPrompt) {
      this.handleUserMessage(initialPrompt, opts);
    }
  }

  close() {
    if (!this.overlay) return;
    this._setMobileSidebarOpen(false);
    this.voiceController?.stopCommand();
    this.overlay.classList.add('hidden');
    this.onVisibilityChange(false);
  }

  _scrollBottom() {
    if (this.messagesEl) {
      this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
    }
  }

  _appendTyping() {
    const el = document.createElement('div');
    el.className = 'chat-msg is-bot is-typing';
    el.innerHTML = `<span class="typing-dots"><span></span><span></span><span></span></span><span>${ASSISTANT_NAME} đang trả lời…</span>`;
    this.messagesEl.appendChild(el);
    this._scrollBottom();
    return el;
  }

  _renderUserBubble(msg) {
    const el = document.createElement('div');
    el.className = 'chat-msg is-user';
    if (msg.attachments && msg.attachments.length) {
      const attGrid = document.createElement('div');
      attGrid.className = 'chat-msg-atts';
      msg.attachments.forEach((a) => {
        if (a.previewUrl) {
          const img = document.createElement('img');
          img.src = a.previewUrl;
          img.alt = a.name || 'Ảnh đính kèm';
          img.className = 'chat-msg-att-img';
          attGrid.appendChild(img);
        } else {
          const tag = document.createElement('span');
          tag.className = 'chat-msg-att-tag';
          tag.innerHTML = `<i data-lucide="paperclip"></i><span>${escapeHtml(a.name)}</span>`;
          attGrid.appendChild(tag);
        }
      });
      el.appendChild(attGrid);
    }
    if (msg.text) {
      const textDiv = document.createElement('div');
      if (msg.fromVoice) {
        textDiv.innerHTML = `<span class="chat-voice-tag"><i data-lucide="mic"></i></span><span>${escapeHtml(msg.text)}</span>`;
      } else {
        textDiv.textContent = msg.text;
      }
      el.appendChild(textDiv);
    }
    this.messagesEl.appendChild(el);
    refreshIcons(el);
  }

  _renderBotBubble(text, { copyText = '', previewAction = null, quickButton = null, speak = false } = {}) {
    const el = document.createElement('div');
    el.className = 'chat-msg is-bot';

    const contentEl = document.createElement('div');
    contentEl.className = 'chat-bot-content';
    renderRichBotContent(contentEl, text, {
      onToast: (msg, type) => showToast(msg, type),
    });
    el.appendChild(contentEl);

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
            showToast('Không truy cập được clipboard.', 'error');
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
          card.innerHTML = `<div class="assistant-preview-title"><i data-lucide="check-circle-2"></i><span>Đã thực hiện thành công</span></div><div class="assistant-preview-detail">${escapeHtml(previewAction.doneText)}</div>`;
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

      btnRow.append(confirmBtn, cancelBtn);
      card.appendChild(btnRow);
      el.appendChild(card);
    }

    this.messagesEl.appendChild(el);
    refreshIcons(el);
    this._scrollBottom();
    if (speak && this.voiceController) {
      const plain = String(text || '').replace(/```[\s\S]*?```/g, '').replace(/[*_~`#]/g, '').trim();
      if (plain) this.voiceController.speak(plain.slice(0, 320));
    }
  }

  _recordMessage(role, text, extra = {}) {
    const conv = this._getActiveConv();
    const safeExtra = { ...extra };
    if (Array.isArray(safeExtra.attachments)) {
      safeExtra.attachments = safeExtra.attachments.map((a) => ({
        name: a.name,
        size: a.size,
        mimeType: a.mimeType,
        kind: a.kind,
        previewUrl: a.kind === 'inline' && a.previewUrl && a.previewUrl.length < 40000 ? a.previewUrl : '',
      }));
    }
    const msg = {
      id: makeId('msg'),
      role,
      text: String(text || ''),
      ts: Date.now(),
      ...safeExtra,
    };
    if (!Array.isArray(conv.messages)) conv.messages = [];
    conv.messages.push(msg);
    conv.updatedAt = msg.ts;

    // Auto-title conversation from first real user prompt
    if (role === 'user' && conv.title === 'Cuộc trò chuyện mới' && msg.text) {
      conv.title = msg.text.replace(/\s+/g, ' ').trim().slice(0, 40) + (msg.text.length > 40 ? '…' : '');
      this._renderSidebar();
    }
    this._saveConversations();
    return msg;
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
          heading: `Đề xuất từ ${ASSISTANT_NAME}`,
          detail: `"${action.title}" • Cụm: ${pillarName}`,
          doneText: `Đã tạo việc "${action.title}" trong ${pillarName}.`,
          execute: () =>
            this.onCreateTask({
              pillarId,
              title: String(action.title).trim(),
              status: 'todo',
              priority: ['high', 'medium', 'low'].includes(action.priority) ? action.priority : 'medium',
              dueDate: action.dueDate || '',
              note: action.note || `Tạo qua ${ASSISTANT_NAME}`,
            }),
        },
      };
    }
    return { previewAction: null, quickButton: null };
  }

  _buildConvHistoryForApi() {
    const conv = this._getActiveConv();
    return (conv.messages || [])
      .slice(-11, -1) // exclude current user message just pushed
      .filter((m) => m.text && m.text.trim())
      .map((m) => ({
        role: m.role === 'user' ? 'user' : 'model',
        text: m.text.slice(0, 2000),
      }));
  }

  async handleUserMessage(rawText, { fromVoice = false, attachments = [] } = {}) {
    if (this.isBusy) return;
    const text = String(rawText || '').trim();
    if (!text && !attachments.length) return;

    const userMsg = this._recordMessage('user', text, { fromVoice, attachments });
    this._renderUserBubble(userMsg);
    this._scrollBottom();

    const dashboard = this.getDashboard();
    if (!dashboard) {
      const reply = 'Chưa có dữ liệu bảng điều hành. Anh đăng nhập hoặc mở chế độ Demo trước giúp em nhé.';
      this._recordMessage('bot', reply);
      this._renderBotBubble(reply, { speak: fromVoice });
      return;
    }

    const norm = normalizeVN(text);
    const tasks = dashboard.tasks || [];
    const m = dashboard.metrics || {};

    // 1. Instant local navigation commands (only when no attachments)
    if (!attachments.length) {
      if (/^(mo|sang|xem)\s+(bang\s+)?kanban$/.test(norm)) {
        this.close();
        this.onSwitchView('kanban');
        showToast('Đã chuyển sang Bảng Kanban.', 'info');
        return;
      }
      if (/^(ve|mo|xem)\s+(khong gian\s+)?3d$/.test(norm)) {
        this.close();
        this.onSwitchView('3d');
        showToast('Đã trở về Không Gian 3D.', 'info');
        return;
      }
      if (/^mo\s+ma tran|^ma tran san pham$/.test(norm)) {
        this.close();
        this.onOpenMatrix();
        return;
      }
      if (/^(chuyen|bat)\s+(giao dien\s+)?sang$/.test(norm)) {
        this.onToggleTheme('light');
        const reply = 'Em đã chuyển sang giao diện **Ngân hà Sáng** rồi ạ.';
        this._recordMessage('bot', reply);
        this._renderBotBubble(reply, { speak: fromVoice });
        return;
      }
      if (/^(chuyen|bat)\s+(giao dien\s+)?toi$/.test(norm)) {
        this.onToggleTheme('dark');
        const reply = 'Em đã chuyển sang giao diện **Ngân hà Tối** rồi ạ.';
        this._recordMessage('bot', reply);
        this._renderBotBubble(reply, { speak: fromVoice });
        return;
      }
      if (/^bao cao dau ngay$|^bao cao sang$|^briefing$/.test(norm)) {
        const briefing = buildMorningBriefing(dashboard);
        this._recordMessage('bot', briefing);
        this._renderBotBubble(briefing, { copyText: briefing, speak: fromVoice });
        return;
      }
    }

    // 2. Real Gemini Free Tier (prioritizes app data first, then general reasoning)
    const geminiStatus = this.getGeminiStatus();
    if (geminiStatus?.active && typeof this.onAskLiveGemini === 'function') {
      this.isBusy = true;
      const typingEl = this._appendTyping();
      if (this.sendBtn) this.sendBtn.disabled = true;
      try {
        const res = await this.onAskLiveGemini(text, {
          model: this.getGeminiModel(),
          fallbackModels: this.models.map((x) => x.id),
          history: this._buildConvHistoryForApi(),
          attachments,
          dashboardSnapshot: dashboard,
        });
        typingEl.remove();
        if (res && res.ok) {
          if (res.fallbackUsed && res.engine) {
            if (!this.models.some((m) => m.id === res.engine)) {
              this.models.push({ id: res.engine, label: res.engine, shortLabel: res.engine.replace(/^gemini-/i, ''), freeTier: true });
              this._renderModelOptions();
            }
            this.onSelectGeminiModel(res.engine);
            if (this.modelSelect) this.modelSelect.value = res.engine;
            showToast(`Model trước đang quá tải — Linh Nhi đã tự chuyển sang ${res.engine}.`, 'info');
          }
          const { previewAction, quickButton } = this._buildPreviewFromGeminiAction(res.suggestedAction);
          const reply = res.reply || 'Em chưa nhận được nội dung phù hợp từ Gemini ạ.';
          this._recordMessage('bot', reply);
          this._renderBotBubble(reply, { previewAction, quickButton, speak: fromVoice });
          return;
        }
        const errMsg = `Em chưa gọi được Gemini (${res?.message || 'Lỗi không xác định'}). Anh chờ vài giây rồi thử gửi lại giúp em nhé.`;
        this._recordMessage('bot', errMsg);
        this._renderBotBubble(errMsg, {
          speak: false,
          quickButton: {
            label: 'Mở Cài đặt Gemini',
            icon: 'settings',
            onClick: () => {
              this.close();
              this.onOpenSettings();
            },
          },
        });
        return;
      } catch (err) {
        typingEl.remove();
        const errMsg = `Hiện các model Gemini đang quá tải tạm thời (**${err.message}**).\nAnh thử gửi lại sau vài giây hoặc chọn model khác trên thanh tiêu đề giúp em nhé.`;
        this._recordMessage('bot', errMsg);
        this._renderBotBubble(errMsg, {
          speak: fromVoice,
          quickButton: {
            label: 'Mở Cài đặt Gemini',
            icon: 'settings',
            onClick: () => {
              this.close();
              this.onOpenSettings();
            },
          },
        });
        return;
      } finally {
        this.isBusy = false;
        if (this.sendBtn) this.sendBtn.disabled = false;
      }
    }

    // 3. Offline Local Fallback (0đ — when no Gemini API key is configured yet)
    const completeMatch = text.match(/(?:hoàn thành|hoan thanh|xong|đóng|dong)\s+(TK-\d+)/i);
    if (completeMatch) {
      const taskId = completeMatch[1].toUpperCase();
      const target = tasks.find((t) => String(t.id).toUpperCase() === taskId);
      const reply = target
        ? `Em đã chuẩn bị cập nhật **${target.id}**. Anh xác nhận bên dưới nhé:`
        : `Em không tìm thấy việc mã **${taskId}** trong hệ thống ạ.`;
      this._recordMessage('bot', reply);
      this._renderBotBubble(reply, {
        speak: fromVoice,
        previewAction: target
          ? {
              heading: 'Xác nhận hoàn thành việc',
              detail: `${target.id}: ${target.title} → Hoàn thành`,
              doneText: `Đã đánh dấu hoàn thành ${target.id}.`,
              execute: () => this.onUpdateTaskStatus(target.id, 'done'),
            }
          : null,
      });
      return;
    }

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
      const cleanTitle = rawPayload.replace(/^[:\-]\s*/, '').trim() || 'Việc điều hành mới';
      const pillarName = PILLAR_MAP[pillarId]?.name || pillarId;
      const reply = `Em đã lên bản nháp việc mới cho anh. Anh bấm xác nhận để lưu nhé:`;
      this._recordMessage('bot', reply);
      this._renderBotBubble(reply, {
        speak: fromVoice,
        previewAction: {
          heading: 'Xem trước việc mới',
          detail: `"${cleanTitle}" • Cụm: ${pillarName} • Trạng thái: Chờ xử lý`,
          doneText: `Đã tạo việc "${cleanTitle}" trong ${pillarName}.`,
          execute: () =>
            this.onCreateTask({
              pillarId,
              title: cleanTitle,
              status: 'todo',
              priority: 'medium',
              dueDate: '',
              note: `Tạo qua trợ lý ${ASSISTANT_NAME}`,
            }),
        },
      });
      return;
    }

    if (/bieu do|chart|thong ke cong viec|tong quan/.test(norm)) {
      const done = tasks.filter((t) => t.status === 'done').length;
      const labels = PILLARS.map((p) => p.shortName);
      const dataDone = PILLARS.map((p) => tasks.filter((t) => t.pillarId === p.id && t.status === 'done').length);
      const dataLeft = PILLARS.map((p) => tasks.filter((t) => t.pillarId === p.id && t.status !== 'done').length);
      const reply = `Hiện toàn hệ thống có **${done}/${tasks.length}** việc hoàn thành.\n\n\`\`\`chart\n${JSON.stringify({
        type: 'bar',
        title: 'Tiến độ công việc 6 trụ cột VIFUSOFT',
        labels,
        datasets: [
          { label: 'Đã xong', data: dataDone, color: '#10b981' },
          { label: 'Còn lại', data: dataLeft, color: '#0284c7' },
        ],
      })}\n\`\`\``;
      this._recordMessage('bot', reply);
      this._renderBotBubble(reply, { speak: fromVoice });
      return;
    }

    if (/tre han|qua han|can uu tien|khan cap/.test(norm)) {
      const overdue = tasks.filter(isTaskOverdue);
      const reply = !overdue.length
        ? 'Tuyệt vời ạ! Hiện không có việc nào bị trễ hạn.'
        : `Hiện có **${overdue.length}** việc trễ hạn anh cần ưu tiên:\n\n${overdue
            .map((t) => `- **${t.id}** [${PILLAR_MAP[t.pillarId]?.shortName || t.pillarId}]: ${t.title} *(Hạn: ${formatDateVN(t.dueDate)})*`)
            .join('\n')}`;
      this._recordMessage('bot', reply);
      this._renderBotBubble(reply, { speak: fromVoice });
      return;
    }

    if (/doanh thu|don hang|ban quyen|license|key/.test(norm)) {
      const s = m.sales_orders || {};
      const l = m.license_center || {};
      const reply = `**Tóm tắt Bán hàng & Bản quyền:**\n- Doanh thu tháng: **${formatCurrencyVND(s.revenueMonth || 0)}**\n- App bán được: **${formatNumber(s.appsSold || 0)}** • Đơn chờ: **${formatNumber(s.pendingOrders || 0)}**\n- Key đang hoạt động: **${formatNumber(l.activeKeys || 0)}/${formatNumber(l.totalKeysIssued || 0)}**\n- Key sắp hết hạn (15 ngày): **${formatNumber(l.expiringSoon || 0)}** • Lỗi kích hoạt: **${formatNumber(l.activationErrors || 0)}**`;
      this._recordMessage('bot', reply);
      this._renderBotBubble(reply, { speak: fromVoice });
      return;
    }

    if (/views?|luot xem|youtube|facebook|tiktok|truyen thong/.test(norm)) {
      const md = m.media_hub || {};
      const total = (Number(md.youtubeViews) || 0) + (Number(md.facebookViews) || 0) + (Number(md.tiktokViews) || 0);
      const reply = `**Thống kê Media Hub** (**${formatNumber(total)}** lượt xem):\n- TikTok: **${formatNumber(md.tiktokViews || 0)}**\n- YouTube: **${formatNumber(md.youtubeViews || 0)}**\n- Facebook: **${formatNumber(md.facebookViews || 0)}**\n- Video demo: **${formatNumber(md.demoVideos || 0)}** • Bài lên lịch: **${formatNumber(md.scheduledPosts || 0)}**`;
      this._recordMessage('bot', reply);
      this._renderBotBubble(reply, { speak: fromVoice });
      return;
    }

    if (/cskh|chatbot|ticket|hoi bot/.test(norm)) {
      const c = m.cskh_chatbot || {};
      const reply = `**Tình trạng CSKH & Chatbot:**\n- Lượt hỏi bot: **${formatNumber(c.totalInquiries || 0)}**\n- Tỷ lệ tự giải quyết: **${Number(c.botResolvedRate || 0).toFixed(1)}%**\n- Ticket cần anh xử lý: **${formatNumber(c.adminTickets || 0)}**\n- Phản hồi TB: **${formatNumber(c.avgReplyMinutes || 0)} phút**`;
      this._recordMessage('bot', reply);
      this._renderBotBubble(reply, { speak: fromVoice });
      return;
    }

    const guessedPillar = detectPillarId(norm);
    if (/^xem\s+/.test(norm) && guessedPillar) {
      this.close();
      this.onOpenPillar(guessedPillar);
      return;
    }

    const fallback = `Hiện em đang ở chế độ **Cục bộ 0đ** (chưa gắn Gemini API Key). Anh vẫn có thể hỏi nhanh:\n- *"Việc trễ hạn"*, *"Báo cáo đầu ngày"*, *"Biểu đồ công việc"*, *"Doanh thu & Key"*, *"Views Media"*\n- *"Tạo việc ... cho Sản phẩm"*, *"Hoàn thành TK-..."*\n\nAnh gắn **Gemini API Key (Free Tier)** trong **Cài đặt** để em mở khóa toàn bộ khả năng hỏi đáp tự do, đọc ảnh/file, vẽ sơ đồ SVG và tạo tài liệu tải về máy nhé!`;
    this._recordMessage('bot', fallback);
    this._renderBotBubble(fallback, {
      speak: fromVoice,
      quickButton: {
        label: 'Mở Cài đặt Gemini',
        icon: 'sparkles',
        onClick: () => {
          this.close();
          this.onOpenSettings();
        },
      },
    });
  }
}
