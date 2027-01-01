/**
 * VIFUSOFT 3D Operational Hub — Main Application Controller
 */

import { ASSISTANT_NAME, PILLARS, PILLAR_MAP, DEFAULT_SETTINGS, STORAGE_KEYS, restoreGlassSettings } from './config.js?v=25';
import { HubApi } from './api.js?v=25';
import { OperationalHubScene } from './scene3d.js?v=25';
import { KanbanView } from './kanban.js?v=25';
import { AssistantModal } from './assistant.js?v=25';
import { VoiceController } from './voice.js?v=25';
import {
  AlertsPopover,
  BadgeOverlay,
  ConfirmModal,
  MatrixModal,
  PillarDrawer,
  TaskModal,
  TaskResultModal,
  refreshIcons,
  setButtonLoading,
  showToast,
  updateOverviewHud,
} from './ui.js?v=25';

function loadSettings() {
  const rawInterval = Number(localStorage.getItem(STORAGE_KEYS.REFRESH_INTERVAL) || DEFAULT_SETTINGS.refreshInterval);
  const clampedInterval = Number.isFinite(rawInterval)
    ? Math.min(1440 * 60000, Math.max(60000, rawInterval))
    : DEFAULT_SETTINGS.refreshInterval;
  return {
    theme: localStorage.getItem(STORAGE_KEYS.THEME) || DEFAULT_SETTINGS.theme,
    autoRotate: localStorage.getItem(STORAGE_KEYS.AUTO_ROTATE) === 'true',
    rotateSpeed: Number(localStorage.getItem(STORAGE_KEYS.ROTATE_SPEED) || DEFAULT_SETTINGS.rotateSpeed),
    autoRefresh: localStorage.getItem(STORAGE_KEYS.AUTO_REFRESH) === 'true',
    refreshInterval: clampedInterval,
    assistantName: ASSISTANT_NAME,
    voiceWake: localStorage.getItem(STORAGE_KEYS.VOICE_WAKE) === 'true',
    voiceTts: localStorage.getItem(STORAGE_KEYS.VOICE_TTS) === 'true',
    geminiModel: localStorage.getItem(STORAGE_KEYS.GEMINI_MODEL) || DEFAULT_SETTINGS.geminiModel,
  };
}

class OperationalHubApp {
  constructor() {
    this.settings = loadSettings();
    this.activeView = '3d'; // '3d' | 'kanban'
    this.dashboard = null;
    this.refreshTimer = null;
    this.scene = null;

    this.api = new HubApi({
      onUnauthorized: (msg) => {
        showToast(msg || 'Phiên đăng nhập đã hết hạn.', 'error');
        this.enterLoggedOutState();
      },
    });

    // Core DOM references
    this.loginScreen = document.getElementById('login-screen');
    this.loginForm = document.getElementById('login-form');
    this.loginApiUrlInput = document.getElementById('login-api-url');
    this.loginPasswordInput = document.getElementById('login-password');
    this.loginTogglePwBtn = document.getElementById('login-toggle-pw');
    this.loginErrorEl = document.getElementById('login-error');
    this.loginErrorTextEl = document.getElementById('login-error-text');
    this.loginSubmitBtn = document.getElementById('login-submit-btn');
    this.demoModeBtn = document.getElementById('demo-mode-btn');
    this.loginThemeToggle = document.getElementById('login-theme-toggle');

    this.headerEl = document.getElementById('app-header');
    this.overviewHudEl = document.getElementById('overview-hud');
    this.sceneHintEl = document.getElementById('scene-hint');
    this.kanbanViewEl = document.getElementById('kanban-view');
    this.syncBtn = document.getElementById('sync-status-btn');
    this.syncTextEl = document.getElementById('sync-status-text');
    this.syncRefreshIcon = document.getElementById('sync-refresh-icon');
    this.view3dBtn = document.getElementById('view-3d-btn');
    this.viewKanbanBtn = document.getElementById('view-kanban-btn');
    this.headerThemeBtn = document.getElementById('header-theme-btn');
    this.brandHomeLink = document.getElementById('brand-home-link');
    this.matrixOpenBtn = document.getElementById('matrix-open-btn');
    this.assistantDock = document.getElementById('assistant-dock');
    this.assistantFab = document.getElementById('assistant-fab');
    this.assistantSpeechBubble = document.getElementById('assistant-speech-bubble');
    this.greetingTimer = null;
    this.runningGeminiTaskIds = new Set();
    this.pendingStatusUpdates = 0;
    this.syncSeq = 0;
    this.mobileMenuBtn = document.getElementById('mobile-menu-btn');
    this.mobileMenuDropdown = document.getElementById('mobile-menu-dropdown');
    this.mobileMenuPillars = document.getElementById('mobile-menu-pillars');
    this.overviewHudCloseBtn = document.getElementById('overview-hud-close-btn');

    // Settings modal DOM
    this.settingsModal = document.getElementById('settings-modal');
    this.themeLightBtn = document.getElementById('theme-light-btn');
    this.themeDarkBtn = document.getElementById('theme-dark-btn');
    this.autoRotateCheck = document.getElementById('setting-autorotate');
    this.rotateSpeedInput = document.getElementById('setting-rotate-speed');
    this.rotateSpeedVal = document.getElementById('setting-rotate-speed-val');
    this.resetCameraBtn = document.getElementById('setting-reset-camera-btn');
    this.autoRefreshCheck = document.getElementById('setting-autorefresh');
    this.refreshMinutesInput = document.getElementById('setting-refresh-minutes');
    this.settingPwCurrent = document.getElementById('setting-pw-current');
    this.settingPwNew = document.getElementById('setting-pw-new');
    this.settingPwConfirm = document.getElementById('setting-pw-confirm');
    this.changePwBtn = document.getElementById('setting-change-pw-btn');
    this.settingPwStatus = document.getElementById('setting-pw-status');
    this.settingApiUrlInput = document.getElementById('setting-api-url');
    this.saveApiBtn = document.getElementById('setting-save-api-btn');
    this.settingApiStatus = document.getElementById('setting-api-status');
    this.voiceWakeCheck = document.getElementById('setting-voice-wake');
    this.voiceWakeDesc = document.getElementById('setting-voice-wake-desc');
    this.voiceTtsCheck = document.getElementById('setting-voice-tts');
    this.demoGeminiKeyInput = document.getElementById('setting-demo-gemini-key');
    this.saveGeminiKeyBtn = document.getElementById('setting-save-gemini-key-btn');
    this.clearGeminiKeyBtn = document.getElementById('setting-clear-gemini-key-btn');
    this.settingGeminiStatus = document.getElementById('setting-gemini-status');
    this.sessionInfoEl = document.getElementById('setting-session-info');
    this.logoutBtn = document.getElementById('setting-logout-btn');

    // Apply saved theme & Liquid Glass optical tokens immediately
    restoreGlassSettings();
    this.applyTheme(this.settings.theme, false);

    // Initialize UI components
    this.badgeOverlay = new BadgeOverlay(document.getElementById('pillar-badges-layer'), {
      onClickBadge: (pillarId) => this.openPillar(pillarId),
      onClickHQ: () => {
        this.drawer.close();
        if (this.scene) this.scene.resetCamera();
      },
    });

    this.drawer = new PillarDrawer({
      onClose: () => {
        if (this.scene && this.activeView === '3d') {
          this.scene.resetCamera();
        } else if (this.scene) {
          this.scene.setSelectedPillar(null);
        }
        this.syncSceneModelsVisibility();
      },
      onAddTask: (pillarId) => this.taskModal.openCreate(pillarId),
      onStatusChange: (taskId, status) => this.handleQuickStatusChange(taskId, status),
      onEditTask: (taskId) => this.handleOpenEditTask(taskId),
      onDeleteTask: (taskId) => this.handleDeleteTask(taskId),
      onAskGeminiTask: (task) => this.openAssistantForTask(task),
      onViewTaskResult: (task) => this.openTaskResultModal(task),
      isTaskRunning: (taskId) => this.runningGeminiTaskIds.has(taskId),
    });

    this.kanban = new KanbanView({
      onStatusChange: (taskId, status) => this.handleQuickStatusChange(taskId, status),
      onEditTask: (taskId) => this.handleOpenEditTask(taskId),
      onDeleteTask: (taskId) => this.handleDeleteTask(taskId),
      onAddTask: (pillarId, status = 'todo') => this.taskModal.openCreate(pillarId, status),
      onAskGeminiTask: (task) => this.openAssistantForTask(task),
      onViewTaskResult: (task) => this.openTaskResultModal(task),
      isTaskRunning: (taskId) => this.runningGeminiTaskIds.has(taskId),
      refreshIcons,
    });

    this.confirmModal = new ConfirmModal({
      onVisibilityChange: () => this.syncSceneModelsVisibility(),
    });
    this.resultModal = new TaskResultModal({
      onChatFurther: (task) => this.openAssistantForTask(task),
      onEditTask: (taskId) => this.handleOpenEditTask(taskId),
      onRetryGeminiTask: (task) => this._runLinhNhiForTask(task),
      isTaskRunning: (taskId) => this.runningGeminiTaskIds.has(taskId),
      onVisibilityChange: () => this.syncSceneModelsVisibility(),
    });
    this.taskModal = new TaskModal({
      onSubmit: (editId, payload) => this.handleSaveTask(editId, payload),
      onVisibilityChange: () => this.syncSceneModelsVisibility(),
    });
    this.matrixModal = new MatrixModal({
      getDashboard: () => this.dashboard,
      onToggleCheck: (code, field, val) => this.handleToggleProductCheck(code, field, val),
      onVisibilityChange: () => this.syncSceneModelsVisibility(),
    });
    this.alertsPopover = new AlertsPopover({
      getDashboard: () => this.dashboard,
      getLogs: () => this.getAuditLogs(),
      onOpenPillar: (pillarId) => this.openPillar(pillarId),
      onOpenBriefing: () => this.assistantModal.open('Báo cáo đầu ngày'),
    });

    this.voiceController = new VoiceController({
      assistantName: ASSISTANT_NAME,
      wakeEnabled: this.settings.voiceWake,
      ttsEnabled: this.settings.voiceTts,
      onWake: (remainder) => {
        if (!this.dashboard) return;
        if (remainder) {
          this.assistantModal.open(remainder, { fromVoice: true, skipFocus: true });
        } else {
          this.assistantModal.open('', { skipFocus: true });
          this.voiceController.startCommand();
        }
      },
      onInterim: (text) => this.assistantModal?.setInterimTranscript(text),
      onFinalCommand: (text) => {
        if (text && this.dashboard) {
          this.assistantModal.handleUserMessage(text, { fromVoice: true });
        }
      },
      onStateChange: (mode) => this.assistantModal?.syncVoiceState(mode),
      onError: (msg) => showToast(msg, 'error'),
      onWakeDisabled: () => {
        this.settings.voiceWake = false;
        localStorage.setItem(STORAGE_KEYS.VOICE_WAKE, 'false');
        if (this.voiceWakeCheck) this.voiceWakeCheck.checked = false;
      },
    });

    this.assistantModal = new AssistantModal({
      getDashboard: () => this.dashboard,
      getMode: () => this.api.mode,
      getGeminiStatus: () => this.getGeminiStatus(),
      getGeminiModel: () => this.settings.geminiModel,
      onSelectGeminiModel: (modelId) => {
        this.settings.geminiModel = modelId;
        localStorage.setItem(STORAGE_KEYS.GEMINI_MODEL, modelId);
        showToast(`Đã chuyển model Gemini → ${modelId}`, 'info');
      },
      onOpenSettings: () => this.openSettings(),
      onOpenPillar: (pillarId) => this.openPillar(pillarId),
      onSwitchView: (view) => this.switchView(view),
      onToggleTheme: (theme) => this.applyTheme(theme, true),
      onOpenMatrix: () => this.matrixModal.open(),
      onCreateTask: (payload) => this.handleSaveTask(null, payload),
      onUpdateTaskStatus: (taskId, status) => this.handleQuickStatusChange(taskId, status),
      onAskLiveGemini: (msg, ctx) => this.api.askAssistant(msg, ctx),
      onProbeModels: () => this.api.probeFreeModels(),
      onConfirmDelete: (opts) => this.confirmModal.open(opts),
      voiceController: this.voiceController,
      onVisibilityChange: () => this.syncSceneModelsVisibility(),
    });

    this._initScene3D();
    this._bindEvents();
    this._syncSettingsControls();
    refreshIcons();
    this._bootstrapSession();
  }

  _initScene3D() {
    const container = document.getElementById('scene-container');
    try {
      this.scene = new OperationalHubScene(container, {
        theme: this.settings.theme,
        onSelectPillar: (pillarId) => this.openPillar(pillarId, false),
        onSelectHq: () => this.drawer.close(),
        onUpdateBadges: (projected, hqPos) => this.badgeOverlay.updatePositions(projected, hqPos),
      });
      this.scene.setAutoRotate(this.settings.autoRotate, this.settings.rotateSpeed);
    } catch (err) {
      console.error('WebGL initialization failed:', err);
      document.getElementById('webgl-fallback').classList.remove('hidden');
      this.scene = null;
    }
  }

  _bindEvents() {
    // Login password visibility toggle
    this.loginTogglePwBtn.addEventListener('click', () => {
      const isPw = this.loginPasswordInput.type === 'password';
      this.loginPasswordInput.type = isPw ? 'text' : 'password';
      this.loginTogglePwBtn.innerHTML = `<i data-lucide="${isPw ? 'eye-off' : 'eye'}"></i>`;
      refreshIcons(this.loginTogglePwBtn);
    });

    // Live login submit
    this.loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      this.loginErrorEl.classList.add('hidden');
      const apiUrl = this.loginApiUrlInput.value.trim();
      const pw = this.loginPasswordInput.value;

      setButtonLoading(this.loginSubmitBtn, true, 'Đang đăng nhập…');
      try {
        await this.api.login(apiUrl, pw);
        this.loginPasswordInput.value = '';
        await this.loadDashboardAndEnter();
        showToast('Đăng nhập thành công. Đã kết nối dữ liệu live.', 'success');
      } catch (err) {
        this.loginErrorTextEl.textContent = err.message || 'Đăng nhập thất bại.';
        this.loginErrorEl.classList.remove('hidden');
      } finally {
        setButtonLoading(this.loginSubmitBtn, false);
      }
    });

    // Demo mode button
    this.demoModeBtn.addEventListener('click', () => {
      const mock = this.api.startDemo();
      this.dashboard = mock;
      this.enterAuthenticatedState();
      this.renderAll();
      showToast('Đang ở chế độ Xem thử Demo (dữ liệu giả lập).', 'info');
    });

    // Header actions
    this.brandHomeLink.addEventListener('click', (e) => {
      e.preventDefault();
      if (this.activeView !== '3d') this.switchView('3d');
      this.drawer.close();
      if (this.scene) this.scene.resetCamera();
    });

    this.syncBtn.addEventListener('click', () => this.refreshData(true));
    this.view3dBtn.addEventListener('click', () => this.switchView('3d'));
    this.viewKanbanBtn.addEventListener('click', () => this.switchView('kanban'));
    this.headerThemeBtn?.addEventListener('click', () => {
      const next = this.settings.theme === 'dark' ? 'light' : 'dark';
      this.applyTheme(next, true);
    });
    this.loginThemeToggle?.addEventListener('click', () => {
      const next = this.settings.theme === 'dark' ? 'light' : 'dark';
      this.applyTheme(next, true);
    });
    this.matrixOpenBtn?.addEventListener('click', () => this.matrixModal.open());

    // Mobile dropdown menu (keeps mobile 3D viewport clean & unobstructed)
    if (this.mobileMenuPillars) {
      this.mobileMenuPillars.innerHTML = PILLARS.map(
        (p) => `<button type="button" class="mm-item mm-pillar-item" data-mm-pillar="${p.id}">
          <i data-lucide="${p.icon}"></i>
          <span>${p.shortName}</span>
        </button>`
      ).join('');
      this.mobileMenuPillars.querySelectorAll('[data-mm-pillar]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this._closeMobileMenu();
          this.openPillar(btn.dataset.mmPillar);
        });
      });
    }
    this.mobileMenuBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = this.mobileMenuDropdown?.classList.contains('hidden');
      this.mobileMenuDropdown?.classList.toggle('hidden', !willOpen);
      this.mobileMenuBtn.setAttribute('aria-expanded', String(Boolean(willOpen)));
    });
    this.mobileMenuDropdown?.querySelectorAll('[data-mm-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.mmAction;
        this._closeMobileMenu();
        if (act === 'view-3d') this.switchView('3d');
        else if (act === 'view-kanban') this.switchView('kanban');
        else if (act === 'overview') {
          if (this.activeView !== '3d') this.switchView('3d');
          this.overviewHudEl?.classList.add('mobile-open');
          this.overviewHudEl?.classList.remove('hidden');
        } else if (act === 'matrix') this.matrixModal.open();
        else if (act === 'alerts') this.alertsPopover?.toggle();
        else if (act === 'sync') this.refreshData(true);
        else if (act === 'theme') this.applyTheme(this.settings.theme === 'dark' ? 'light' : 'dark', true);
        else if (act === 'settings') this.openSettings();
      });
    });
    this.overviewHudCloseBtn?.addEventListener('click', () => {
      this.overviewHudEl?.classList.remove('mobile-open');
    });
    document.addEventListener('click', (e) => {
      if (!this.mobileMenuDropdown || this.mobileMenuDropdown.classList.contains('hidden')) return;
      if (this.mobileMenuDropdown.contains(e.target) || this.mobileMenuBtn?.contains(e.target)) return;
      this._closeMobileMenu();
    });

    document.getElementById('fallback-kanban-btn')?.addEventListener('click', () => {
      document.getElementById('webgl-fallback').classList.add('hidden');
      this.switchView('kanban');
    });

    // Settings modal
    document.getElementById('settings-open-btn').addEventListener('click', () => this.openSettings());
    document.getElementById('settings-close-btn').addEventListener('click', () => this.closeSettings());
    this.settingsModal.addEventListener('click', (e) => {
      if (e.target === this.settingsModal) this.closeSettings();
    });

    // Settings 3-tab switcher
    this.settingsModal.querySelectorAll('[data-settings-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.settingsTab || 'display';
        this.settingsModal.querySelectorAll('[data-settings-tab]').forEach((b) => {
          const active = b.dataset.settingsTab === target;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', String(active));
        });
        this.settingsModal.querySelectorAll('[data-settings-panel]').forEach((panel) => {
          panel.classList.toggle('hidden', panel.dataset.settingsPanel !== target);
        });
        refreshIcons(this.settingsModal);
      });
    });

    this.themeLightBtn.addEventListener('click', () => this.applyTheme('light', true));
    // keep login switch aria-checked synced inside applyTheme
    this.themeDarkBtn.addEventListener('click', () => this.applyTheme('dark', true));

    this.autoRotateCheck.addEventListener('change', () => {
      this.settings.autoRotate = this.autoRotateCheck.checked;
      localStorage.setItem(STORAGE_KEYS.AUTO_ROTATE, String(this.settings.autoRotate));
      if (this.scene) this.scene.setAutoRotate(this.settings.autoRotate, this.settings.rotateSpeed);
    });

    this.rotateSpeedInput.addEventListener('input', () => {
      const val = Number(this.rotateSpeedInput.value);
      this.settings.rotateSpeed = val;
      this.rotateSpeedVal.textContent = `${val.toFixed(1)}x`;
      localStorage.setItem(STORAGE_KEYS.ROTATE_SPEED, String(val));
      if (this.scene) this.scene.setAutoRotate(this.settings.autoRotate, val);
    });

    this.resetCameraBtn.addEventListener('click', () => {
      if (this.scene) {
        this.drawer.close();
        this.switchView('3d');
        this.scene.resetCamera();
        this.closeSettings();
        showToast('Đã đặt lại góc nhìn 3D tổng quan.', 'info');
      }
    });

    this.autoRefreshCheck.addEventListener('change', () => {
      this.settings.autoRefresh = this.autoRefreshCheck.checked;
      localStorage.setItem(STORAGE_KEYS.AUTO_REFRESH, String(this.settings.autoRefresh));
      this._configureAutoRefresh();
    });

    const commitRefreshMinutes = () => {
      if (!this.refreshMinutesInput) return;
      const raw = Number(this.refreshMinutesInput.value);
      let minutes = Math.round(raw);
      if (!Number.isFinite(raw) || minutes < 1 || minutes > 1440) {
        minutes = Number.isFinite(raw) ? Math.min(1440, Math.max(1, minutes)) : 5;
        showToast('Chu kỳ tự làm mới hợp lệ từ 1 đến 1440 phút.', 'error');
      }
      this.refreshMinutesInput.value = String(minutes);
      this.settings.refreshInterval = minutes * 60000;
      localStorage.setItem(STORAGE_KEYS.REFRESH_INTERVAL, String(this.settings.refreshInterval));
      this._configureAutoRefresh();
    };
    this.refreshMinutesInput?.addEventListener('change', commitRefreshMinutes);
    this.refreshMinutesInput?.addEventListener('blur', commitRefreshMinutes);

    this.changePwBtn?.addEventListener('click', async () => {
      const cur = String(this.settingPwCurrent?.value || '');
      const next = String(this.settingPwNew?.value || '');
      const confirmPw = String(this.settingPwConfirm?.value || '');
      const showPwErr = (msg) => {
        if (!this.settingPwStatus) return;
        this.settingPwStatus.className = 'inline-status err';
        this.settingPwStatus.textContent = msg;
      };
      if (this.settingPwStatus) this.settingPwStatus.classList.add('hidden');
      if (!cur) {
        showPwErr('Vui lòng nhập mật khẩu hiện tại.');
        return;
      }
      if (next.trim().length < 8) {
        showPwErr('Mật khẩu mới phải có tối thiểu 8 ký tự.');
        return;
      }
      if (next !== confirmPw) {
        showPwErr('Mật khẩu xác nhận không khớp với mật khẩu mới.');
        return;
      }
      setButtonLoading(this.changePwBtn, true, 'Đang cập nhật…');
      try {
        const res = await this.api.changePassword(cur, next);
        if (res.token && res.expiresAt) {
          this.api.saveSession(res.token, res.expiresAt);
        }
        if (this.settingPwCurrent) this.settingPwCurrent.value = '';
        if (this.settingPwNew) this.settingPwNew.value = '';
        if (this.settingPwConfirm) this.settingPwConfirm.value = '';
        if (this.settingPwStatus) {
          this.settingPwStatus.className = 'inline-status ok';
          this.settingPwStatus.textContent = res.message || 'Đã đổi mật khẩu đăng nhập thành công.';
        }
        this.logActivity('Đã đổi mật khẩu quản trị.');
        showToast('Đã đổi mật khẩu đăng nhập thành công.', 'success');
      } catch (err) {
        showPwErr(err.message || 'Không thể đổi mật khẩu đăng nhập.');
      } finally {
        setButtonLoading(this.changePwBtn, false);
      }
    });

    this.voiceWakeCheck?.addEventListener('change', () => {
      const ok = this.voiceController.setWakeEnabled(this.voiceWakeCheck.checked);
      this.settings.voiceWake = ok;
      this.voiceWakeCheck.checked = ok;
      localStorage.setItem(STORAGE_KEYS.VOICE_WAKE, String(ok));
      if (ok) {
        showToast(`Đã bật lắng nghe gọi "${ASSISTANT_NAME}".`, 'info');
      }
    });

    this.voiceTtsCheck?.addEventListener('change', () => {
      this.settings.voiceTts = this.voiceTtsCheck.checked;
      this.voiceController.setTtsEnabled(this.settings.voiceTts);
      localStorage.setItem(STORAGE_KEYS.VOICE_TTS, String(this.settings.voiceTts));
    });

    this.saveGeminiKeyBtn?.addEventListener('click', async () => {
      const key = String(this.demoGeminiKeyInput?.value || '').trim();
      if (!key || key.length < 20) {
        if (this.settingGeminiStatus) {
          this.settingGeminiStatus.className = 'inline-status err';
          this.settingGeminiStatus.textContent = 'API Key không hợp lệ (thường bắt đầu bằng AIza...).';
        }
        return;
      }
      this.api.setDemoGeminiKey(key);
      this.assistantModal?.syncEngineBadge();
      if (this.settingGeminiStatus) {
        this.settingGeminiStatus.className = 'inline-status ok';
        this.settingGeminiStatus.textContent = `Đã lưu Key cục bộ. Đang kiểm tra các model Free Tier hoạt động cho ${ASSISTANT_NAME}…`;
      }
      setButtonLoading(this.saveGeminiKeyBtn, true, 'Đang test…');
      try {
        const probe = await this.assistantModal?.runProbeModels({ silent: true });
        if (probe && probe.ok && probe.available?.length) {
          const names = probe.available.map((m) => m.shortLabel || m.id).join(', ');
          const blockedN = (probe.blocked || []).length;
          if (this.settingGeminiStatus) {
            this.settingGeminiStatus.className = 'inline-status ok';
            this.settingGeminiStatus.textContent = `OK! ${probe.available.length} model Free Tier hoạt động: ${names}${blockedN ? ` (đã loại ${blockedN} model bị chặn)` : ''}.`;
          }
          showToast(`Kích hoạt ${ASSISTANT_NAME} thành công (${probe.available.length} model Free Tier).`, 'success');
        } else {
          if (this.settingGeminiStatus) {
            this.settingGeminiStatus.className = 'inline-status err';
            this.settingGeminiStatus.textContent = probe?.message || 'Đã lưu key nhưng chưa tìm thấy model Free Tier phản hồi HTTP 200.';
          }
        }
      } finally {
        setButtonLoading(this.saveGeminiKeyBtn, false);
      }
    });

    this.clearGeminiKeyBtn?.addEventListener('click', () => {
      this.api.setDemoGeminiKey('');
      if (this.demoGeminiKeyInput) this.demoGeminiKeyInput.value = '';
      this.assistantModal?.syncEngineBadge();
      if (this.settingGeminiStatus) {
        this.settingGeminiStatus.className = 'inline-status ok';
        this.settingGeminiStatus.textContent = 'Đã xóa Gemini Key cục bộ. Trợ lý quay về chế độ Cục bộ 0đ (nếu chưa cấu hình trên Apps Script).';
      }
      showToast('Đã xóa Gemini Key cục bộ.', 'info');
    });

    this.saveApiBtn.addEventListener('click', async () => {
      const url = this.settingApiUrlInput.value.trim();
      this.settingApiStatus.classList.add('hidden');
      setButtonLoading(this.saveApiBtn, true, 'Đang kiểm tra…');
      try {
        await this.api.ping(url);
        this.api.setApiUrl(url);
        this.loginApiUrlInput.value = url;
        this.settingApiStatus.className = 'inline-status ok';
        this.settingApiStatus.textContent = 'Kết nối Apps Script thành công. Đã lưu URL cục bộ.';
      } catch (err) {
        this.settingApiStatus.className = 'inline-status err';
        this.settingApiStatus.textContent = err.message || 'Không kết nối được tới URL API.';
      } finally {
        setButtonLoading(this.saveApiBtn, false);
      }
    });

    this.logoutBtn.addEventListener('click', async () => {
      setButtonLoading(this.logoutBtn, true, 'Đang đăng xuất…');
      try {
        await this.api.logout();
      } finally {
        setButtonLoading(this.logoutBtn, false);
        this.closeSettings();
        this.enterLoggedOutState();
        showToast('Đã đăng xuất và xóa token phiên làm việc.', 'info');
      }
    });

    this.assistantSpeechBubble?.addEventListener('click', () => {
      this._hideLinhNhiGreeting();
      this.assistantModal?.open();
    });

    // Global keyboard shortcuts (Ctrl+K, 1-6, 0, K, M, Esc)
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        if (!this.dashboard) return;
        e.preventDefault();
        if (this.assistantModal.isOpen()) this.assistantModal.close();
        else this.assistantModal.open();
        return;
      }

      if (e.key === 'Escape') {
        if (!document.getElementById('confirm-modal').classList.contains('hidden')) return;
        if (this.assistantModal.isOpen()) {
          this.assistantModal.close();
        } else if (this.resultModal?.isOpen()) {
          this.resultModal.close();
        } else if (this.matrixModal.isOpen()) {
          this.matrixModal.close();
        } else if (this.alertsPopover.isOpen()) {
          this.alertsPopover.close();
        } else if (!document.getElementById('task-modal').classList.contains('hidden')) {
          this.taskModal.close();
        } else if (!this.settingsModal.classList.contains('hidden')) {
          this.closeSettings();
        } else if (this.drawer.isOpen()) {
          this.drawer.close();
        }
        return;
      }

      if (!this.dashboard) return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const k = e.key.toLowerCase();
      if (k >= '1' && k <= '6') {
        const pillar = PILLARS[Number(k) - 1];
        if (pillar) this.openPillar(pillar.id);
      } else if (k === '0') {
        this.drawer.close();
        this.switchView('3d');
        if (this.scene) this.scene.resetCamera();
      } else if (k === 'k') {
        this.switchView(this.activeView === 'kanban' ? '3d' : 'kanban');
      } else if (k === 'm') {
        if (this.matrixModal.isOpen()) this.matrixModal.close();
        else this.matrixModal.open();
      }
    });
  }

  async _bootstrapSession() {
    this.loginApiUrlInput.value = this.api.getApiUrl();
    if (this.api.hasSavedLiveSession()) {
      try {
        this.api.mode = 'live';
        await this.loadDashboardAndEnter();
        return;
      } catch {
        this.api.clearSession();
      }
    }
    this.enterLoggedOutState();
  }

  async loadDashboardAndEnter() {
    const data = await this.api.getDashboard();
    this.dashboard = data;
    this.enterAuthenticatedState();
    this.renderAll();
  }

  getAuditLogs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.AUDIT_LOG);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  logActivity(text) {
    const logs = this.getAuditLogs();
    const now = new Date();
    const time = now.toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
    });
    logs.unshift({ text: String(text), time });
    try {
      localStorage.setItem(STORAGE_KEYS.AUDIT_LOG, JSON.stringify(logs.slice(0, 30)));
    } catch {
      // Ignore storage quota issues
    }
    if (this.alertsPopover?.isOpen()) {
      this.alertsPopover.render();
    }
  }

  syncSceneModelsVisibility() {
    const hasOverlay =
      !this.settingsModal.classList.contains('hidden') ||
      !document.getElementById('task-modal').classList.contains('hidden') ||
      !document.getElementById('confirm-modal').classList.contains('hidden') ||
      this.resultModal?.isOpen() ||
      this.matrixModal?.isOpen() ||
      this.assistantModal?.isOpen();
    const show3DModels = Boolean(this.dashboard) && this.activeView === '3d' && !hasOverlay;

    this.badgeOverlay.setVisible(show3DModels);
    this.overviewHudEl?.classList.toggle('hidden', !show3DModels);
    this.sceneHintEl.classList.toggle('hidden', !show3DModels || this.drawer?.isOpen());
    if (this.scene) {
      this.scene.setBackgroundOnly(!show3DModels);
    }
  }

  _closeMobileMenu() {
    this.mobileMenuDropdown?.classList.add('hidden');
    this.mobileMenuBtn?.setAttribute('aria-expanded', 'false');
  }

  getGeminiStatus() {
    if (this.api.mode === 'live' && this.dashboard?.geminiConfigured) {
      return { active: true, label: 'Gemini Free' };
    }
    if (this.api.getDemoGeminiKey()) {
      return { active: true, label: 'Gemini Free' };
    }
    return { active: false, label: 'Cục bộ 0đ' };
  }

  showLinhNhiGreeting() {
    if (!this.assistantSpeechBubble) return;
    this._hideLinhNhiGreeting();
    this.assistantSpeechBubble.classList.remove('hidden', 'is-fading');
    this.greetingTimer = setTimeout(() => {
      this.assistantSpeechBubble?.classList.add('is-fading');
      setTimeout(() => {
        this.assistantSpeechBubble?.classList.add('hidden');
        this.assistantSpeechBubble?.classList.remove('is-fading');
      }, 260);
    }, 3000);
  }

  _hideLinhNhiGreeting() {
    if (this.greetingTimer) {
      clearTimeout(this.greetingTimer);
      this.greetingTimer = null;
    }
    this.assistantSpeechBubble?.classList.add('hidden');
    this.assistantSpeechBubble?.classList.remove('is-fading');
  }

  enterAuthenticatedState() {
    this.loginScreen.classList.add('hidden');
    this.headerEl.classList.remove('hidden');
    this.assistantDock?.classList.remove('hidden');
    this.voiceController?.setAppActive(true);
    this.assistantModal?.syncEngineBadge();
    this.switchView(this.scene ? this.activeView : 'kanban');
    if (this.scene) {
      this.scene.setLoggedIn(true);
    }
    this.syncSceneModelsVisibility();
    this._updateSyncPill();
    this._configureAutoRefresh();
    this.showLinhNhiGreeting();
  }

  enterLoggedOutState() {
    this._stopAutoRefresh();
    this._hideLinhNhiGreeting();
    this.voiceController?.setAppActive(false);
    this.dashboard = null;
    this.drawer.close();
    this.alertsPopover?.close();
    this.matrixModal?.close();
    this.assistantModal?.close();
    this.assistantDock?.classList.add('hidden');
    this.headerEl.classList.add('hidden');
    this.kanbanViewEl.classList.add('hidden');
    this.loginErrorEl.classList.add('hidden');
    this.loginApiUrlInput.value = this.api.getApiUrl();
    this.loginScreen.classList.remove('hidden');
    if (this.scene) {
      this.scene.setLoggedIn(false);
    }
    this.syncSceneModelsVisibility();
  }

  switchView(view) {
    this.activeView = view === 'kanban' ? 'kanban' : '3d';
    const is3D = this.activeView === '3d';

    this.view3dBtn.classList.toggle('active', is3D);
    this.view3dBtn.setAttribute('aria-selected', String(is3D));
    this.viewKanbanBtn.classList.toggle('active', !is3D);
    this.viewKanbanBtn.setAttribute('aria-selected', String(!is3D));

    this.kanbanViewEl.classList.toggle('hidden', is3D);

    if (!is3D) {
      this.drawer.close();
    }
    this.syncSceneModelsVisibility();
    if (!is3D && this.dashboard) {
      this.kanban.render(this.dashboard.tasks);
    }
  }

  applyTheme(theme, persist = true) {
    const next = theme === 'dark' ? 'dark' : 'light';
    this.settings.theme = next;
    document.documentElement.dataset.theme = next;
    this.themeLightBtn.classList.toggle('active', next === 'light');
    this.themeDarkBtn.classList.toggle('active', next === 'dark');
    if (this.loginThemeToggle) {
      this.loginThemeToggle.setAttribute('aria-checked', String(next === 'dark'));
    }
    if (this.headerThemeBtn) {
      this.headerThemeBtn.innerHTML = `<i data-lucide="${next === 'dark' ? 'moon' : 'sun'}"></i>`;
      refreshIcons(this.headerThemeBtn);
    }
    if (this.dashboard) {
      updateOverviewHud(this.dashboard, next, (pillarId) => this.openPillar(pillarId));
    }
    if (persist) {
      localStorage.setItem(STORAGE_KEYS.THEME, next);
    }
    if (this.scene) {
      this.scene.setTheme(next);
    }
  }

  _syncSettingsControls() {
    this.autoRotateCheck.checked = this.settings.autoRotate;
    this.rotateSpeedInput.value = String(this.settings.rotateSpeed);
    this.rotateSpeedVal.textContent = `${this.settings.rotateSpeed.toFixed(1)}x`;
    this.autoRefreshCheck.checked = this.settings.autoRefresh;
    if (this.refreshMinutesInput) {
      const mins = Math.min(1440, Math.max(1, Math.round(this.settings.refreshInterval / 60000)));
      this.refreshMinutesInput.value = String(mins);
    }
    this.settingApiUrlInput.value = this.api.getApiUrl();
    if (this.voiceWakeCheck) this.voiceWakeCheck.checked = this.settings.voiceWake;
    if (this.voiceTtsCheck) this.voiceTtsCheck.checked = this.settings.voiceTts;
    if (this.voiceWakeDesc) {
      this.voiceWakeDesc.textContent = `Gọi "${ASSISTANT_NAME}" để mở trợ lý rảnh tay trên điện thoại/máy tính.`;
    }
    if (this.demoGeminiKeyInput) {
      this.demoGeminiKeyInput.value = this.api.getDemoGeminiKey();
    }
  }

  openSettings() {
    this._syncSettingsControls();
    this.settingApiStatus.classList.add('hidden');
    if (this.settingGeminiStatus) this.settingGeminiStatus.classList.add('hidden');
    if (this.settingPwStatus) this.settingPwStatus.classList.add('hidden');
    if (this.settingPwCurrent) this.settingPwCurrent.value = '';
    if (this.settingPwNew) this.settingPwNew.value = '';
    if (this.settingPwConfirm) this.settingPwConfirm.value = '';
    if (this.api.mode === 'demo') {
      this.sessionInfoEl.textContent = 'Đang xem thử Demo (dữ liệu giả lập cục bộ).';
    } else if (this.api.mode === 'live') {
      this.sessionInfoEl.textContent = 'Đang kết nối Live Google Apps Script với token bảo mật.';
    } else {
      this.sessionInfoEl.textContent = 'Chưa đăng nhập.';
    }
    this.settingsModal.classList.remove('hidden');
    this.syncSceneModelsVisibility();
    refreshIcons(this.settingsModal);
  }

  closeSettings() {
    this.settingsModal.classList.add('hidden');
    this.syncSceneModelsVisibility();
  }

  openPillar(pillarId, focusCamera = true) {
    if (!this.dashboard) return;
    if (this.activeView !== '3d') this.switchView('3d');
    if (focusCamera && this.scene) {
      this.scene.focusPillar(pillarId);
    }
    this.drawer.open(pillarId, this.dashboard);
    this.syncSceneModelsVisibility();
  }

  renderAll() {
    if (!this.dashboard) return;
    this.badgeOverlay.updateStats(this.dashboard.tasks);
    updateOverviewHud(this.dashboard, this.settings.theme, (pillarId) => this.openPillar(pillarId));
    this.alertsPopover?.updateBadge(this.dashboard);
    if (Array.isArray(this.dashboard.availableModels) && this.dashboard.availableModels.length > 0) {
      this.assistantModal?.applyVerifiedModels(this.dashboard.availableModels);
    }
    this.assistantModal?.syncTaskConversations(this.dashboard.tasks, this.api.mode || 'live');
    if (this.resultModal?.isOpen() && this.resultModal.currentTask) {
      const stillExists = (this.dashboard.tasks || []).find((t) => t.id === this.resultModal.currentTask.id);
      if (!stillExists) this.resultModal.close();
      else this.resultModal.refreshIfTask(stillExists);
    }
    this.assistantModal?.syncEngineBadge();
    if (this.matrixModal?.isOpen()) {
      this.matrixModal.render();
    }
    if (this.drawer.isOpen()) {
      this.drawer.render(this.dashboard);
    }
    if (this.activeView === 'kanban') {
      this.kanban.render(this.dashboard.tasks);
    }
    this._updateSyncPill();
  }

  _updateSyncPill(state = null) {
    this.syncBtn.classList.remove('is-demo', 'is-error', 'is-loading');
    this.syncRefreshIcon.classList.remove('spin');

    if (state === 'loading') {
      this.syncBtn.classList.add('is-loading');
      this.syncRefreshIcon.classList.add('spin');
      this.syncTextEl.textContent = 'Đang đồng bộ…';
      return;
    }
    if (state === 'error') {
      this.syncBtn.classList.add('is-error');
      this.syncTextEl.textContent = 'Lỗi đồng bộ';
      return;
    }
    if (this.api.mode === 'demo') {
      this.syncBtn.classList.add('is-demo');
      this.syncTextEl.textContent = 'Chế độ Demo';
    } else {
      this.syncTextEl.textContent = 'Trực tuyến';
    }
  }

  _configureAutoRefresh() {
    this._stopAutoRefresh();
    if (!this.settings.autoRefresh || this.api.mode !== 'live') return;
    this.refreshTimer = setInterval(() => {
      if (!document.hidden) this.refreshData(false);
    }, Math.min(1440 * 60000, Math.max(60000, this.settings.refreshInterval)));
  }

  _stopAutoRefresh() {
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer);
      this.refreshTimer = null;
    }
  }

  async refreshData(notify = false) {
    if (this.api.mode === 'none') return;
    this._updateSyncPill('loading');
    try {
      const fresh = await this.api.getDashboard();
      this.dashboard = fresh;
      this.renderAll();
      if (notify) {
        showToast(
          this.api.mode === 'demo'
            ? 'Đã làm mới dữ liệu Demo.'
            : 'Đã đồng bộ dữ liệu mới nhất từ Google Sheets.',
          'success'
        );
      }
    } catch (err) {
      if (err.code === 'UNAUTHORIZED') return;
      this._updateSyncPill('error');
      showToast(err.message || 'Không đồng bộ được dữ liệu.', 'error');
    }
  }

  async handleToggleProductCheck(code, field, value) {
    try {
      await this.api.toggleProductCheck(code, field, value);
      this.dashboard = await this.api.getDashboard();
      this.renderAll();
      this.logActivity(`Cập nhật ${code}: ${field} → ${value ? 'Hoàn tất' : 'Chưa xong'}`);
      showToast(`Đã cập nhật checklist ${code}.`, 'success');
    } catch (err) {
      showToast(err.message || 'Không cập nhật được ma trận sản phẩm.', 'error');
    }
  }

  openAssistantForTask(task) {
    if (!task) return;
    this.assistantModal.openWithTaskContext(task, { mode: this.api.mode || 'live' });
  }

  openTaskResultModal(task) {
    if (!task) return;
    this.resultModal?.open(task);
  }

  async _runLinhNhiForTask(task) {
    if (!task || !task.id || this.runningGeminiTaskIds.has(task.id)) return;
    this.runningGeminiTaskIds.add(task.id);
    if (task.status !== 'in_progress') {
      task.status = 'in_progress';
      try {
        await this.api.updateTask(task.id, { status: 'in_progress' });
      } catch {
        // ignore status pre-update error
      }
    }
    this.renderAll();
    this.resultModal?.refreshIfTask(task);

    try {
      const model = this.assistantModal?.getGeminiModel?.() || this.settings.geminiModel;
      const fallbackModels = this.assistantModal?.models?.map((m) => m.id);
      const res = await this.api.executeGeminiTask(task, {
        model,
        fallbackModels,
        dashboardSnapshot: this.dashboard,
      });
      if (!res || !res.ok || !res.reply) {
        throw new Error(res?.message || 'Chưa cấu hình GEMINI_API_KEY hoặc model tạm thời không phản hồi.');
      }

      // Ensure the task was not deleted while Gemini was running
      const stillPresent = (this.dashboard?.tasks || []).some((t) => t.id === task.id);
      if (!stillPresent) {
        this.logActivity(`${ASSISTANT_NAME} bỏ qua lưu kết quả vì việc ${task.id} đã bị xóa.`);
        return;
      }

      await this.api.updateTask(task.id, { status: 'done', aiResult: res.reply });
      const seq = ++this.syncSeq;
      const latestDash = await this.api.getDashboard();
      if (seq === this.syncSeq) {
        this.dashboard = latestDash;
      }
      const updated = (this.dashboard?.tasks || []).find((t) => t.id === task.id);
      if (updated) {
        this.resultModal?.refreshIfTask(updated);
      }
      this.logActivity(`${ASSISTANT_NAME} hoàn thành việc: ${task.title}`);
    } catch (err) {
      const errNote = `[Lỗi tự động xử lý] ${err.message || err}`;
      try {
        const stillPresent = (this.dashboard?.tasks || []).some((t) => t.id === task.id);
        if (stillPresent) {
          await this.api.updateTask(task.id, { status: 'in_progress', aiResult: errNote });
          const seq = ++this.syncSeq;
          const latestDash = await this.api.getDashboard();
          if (seq === this.syncSeq) {
            this.dashboard = latestDash;
          }
          const updated = (this.dashboard?.tasks || []).find((t) => t.id === task.id);
          if (updated) {
            this.resultModal?.refreshIfTask(updated);
          }
        }
      } catch {
        // ignore
      }
      this.logActivity(`${ASSISTANT_NAME} gặp lỗi khi xử lý "${task.title}": ${err.message || err}`);
    } finally {
      this.runningGeminiTaskIds.delete(task.id);
      this.renderAll();
      const latest = (this.dashboard?.tasks || []).find((t) => t.id === task.id);
      if (latest) this.resultModal?.refreshIfTask(latest);
    }
  }

  async handleSaveTask(editId, payload) {
    let taskToAutoRun = null;

    if (editId) {
      const existing = (this.dashboard?.tasks || []).find((t) => t.id === editId);
      const shouldAutoRun =
        payload.aiAssignee === 'gemini' &&
        payload.status !== 'done' &&
        (!existing?.aiResult || String(existing.aiResult).startsWith('[Lỗi tự động xử lý]')) &&
        existing?.aiAssignee !== 'gemini';
      const shouldPushAgy =
        payload.aiAssignee === 'antigravity' && existing?.aiAssignee !== 'antigravity';
      const updatePayload = shouldAutoRun ? { ...payload, status: 'in_progress' } : payload;
      await this.api.updateTask(editId, updatePayload);
      this.logActivity(`Cập nhật việc ${editId}: ${payload.title}`);
      if (shouldPushAgy) {
        const pillarShort = PILLAR_MAP[payload.pillarId]?.shortName || 'VIFUSOFT';
        await this.api.createAiJob({
          jobType: 'custom_ai',
          targetApp: pillarShort,
          title: `[${editId}] ${payload.title}`,
        });
        this.logActivity(`Tự đẩy job sang AI_Jobs (Gravity): ${payload.title}`);
        showToast('Đã cập nhật việc & tự đẩy sang hàng đợi Gravity (AI_Jobs).', 'success');
      } else if (!shouldAutoRun) {
        showToast('Đã cập nhật công việc.', 'success');
      }
      this.dashboard = await this.api.getDashboard();
      if (shouldAutoRun) {
        taskToAutoRun = (this.dashboard?.tasks || []).find((t) => t.id === editId);
      }
    } else {
      const isGeminiTask = payload.aiAssignee === 'gemini';
      const createPayload = isGeminiTask ? { ...payload, status: 'in_progress' } : payload;
      const createdRes = await this.api.createTask(createPayload);
      this.logActivity(`Thêm việc mới: ${payload.title}`);

      this.dashboard = await this.api.getDashboard();
      const createdId = createdRes?.id || createdRes?.task?.id;
      const createdTask =
        (createdId && (this.dashboard?.tasks || []).find((t) => t.id === createdId)) ||
        (this.dashboard?.tasks || []).find((t) => t.title === payload.title && t.pillarId === payload.pillarId);

      if (payload.aiAssignee === 'antigravity') {
        const pillarShort = PILLAR_MAP[payload.pillarId]?.shortName || 'VIFUSOFT';
        await this.api.createAiJob({
          jobType: 'custom_ai',
          targetApp: pillarShort,
          title: createdTask?.id ? `[${createdTask.id}] ${payload.title}` : payload.title,
        });
        this.logActivity(`Tự đẩy job sang AI_Jobs (Antigravity): ${payload.title}`);
        showToast('Đã thêm việc & tự đẩy sang hàng đợi Antigravity (AI_Jobs).', 'success');
      } else if (isGeminiTask) {
        taskToAutoRun = createdTask || createdRes?.task || null;
      } else {
        showToast('Đã thêm việc mới.', 'success');
      }
    }

    this.renderAll();
    if (taskToAutoRun) {
      void this._runLinhNhiForTask(taskToAutoRun);
    }
  }

  async handleQuickStatusChange(taskId, newStatus) {
    const task = (this.dashboard?.tasks || []).find((t) => t.id === taskId);
    const prevStatus = task ? task.status : null;
    // Optimistic instant UI update for zero-latency Kanban drag & drop
    if (task && prevStatus !== newStatus) {
      task.status = newStatus;
      this.renderAll();
    }
    this.pendingStatusUpdates++;
    const seq = ++this.syncSeq;
    try {
      await this.api.updateTask(taskId, { status: newStatus });
      this.logActivity(`Đổi trạng thái ${taskId} → ${newStatus}`);
      showToast('Đã cập nhật trạng thái.', 'success');
    } catch (err) {
      // Roll back optimistic change if backend write fails
      if (task && prevStatus !== null) {
        task.status = prevStatus;
        this.renderAll();
      }
      if (err.code !== 'UNAUTHORIZED') {
        showToast(err.message || 'Không cập nhật được trạng thái.', 'error');
      }
    } finally {
      this.pendingStatusUpdates = Math.max(0, this.pendingStatusUpdates - 1);
      if (this.api.mode === 'live' && this.pendingStatusUpdates === 0) {
        try {
          const fresh = await this.api.getDashboard();
          if (seq === this.syncSeq && this.pendingStatusUpdates === 0) {
            this.dashboard = fresh;
            this.renderAll();
          }
        } catch {
          // keep current optimistic state
        }
      }
    }
  }

  handleOpenEditTask(taskId) {
    const task = (this.dashboard?.tasks || []).find((t) => t.id === taskId);
    if (!task) return;
    this.taskModal.openEdit(task);
  }

  async handleDeleteTask(taskId) {
    const task = (this.dashboard?.tasks || []).find((t) => t.id === taskId);
    if (!task) return;
    const confirmed = await this.confirmModal.open({
      title: 'Xóa tác vụ',
      description: 'Tác vụ này sẽ bị xóa khỏi bảng điều hành 3D và Kanban.',
      detail: `${task.id} — ${task.title}`,
      confirmText: 'Xóa tác vụ',
    });
    if (!confirmed) return;
    try {
      await this.api.deleteTask(taskId);
      this.dashboard = await this.api.getDashboard();
      this.renderAll();
      this.logActivity(`Xóa tác vụ ${taskId}: ${task.title}`);
      showToast('Đã xóa tác vụ.', 'info');
    } catch (err) {
      if (err.code !== 'UNAUTHORIZED') {
        showToast(err.message || 'Không xóa được tác vụ.', 'error');
      }
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.__VIFU_HUB__ = new OperationalHubApp();
});
