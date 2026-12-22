/**
 * VIFUSOFT 3D Operational Hub — Auth & API Client
 * Supports both live Google Apps Script Web App (/exec) and local Demo Mode.
 * IMPORTANT: POST requests use Content-Type: text/plain;charset=utf-8 to avoid CORS preflight failures on GAS.
 */

import { STORAGE_KEYS, getTodayIso } from './config.js';
import { createMockDashboard } from './mockData.js';

function parseGeminiResponseText(rawText) {
  const cleaned = String(rawText || '')
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) return { reply: '', suggestedAction: null };
  try {
    const obj = JSON.parse(cleaned);
    if (obj && typeof obj === 'object') {
      return {
        reply: String(obj.reply || '').trim(),
        suggestedAction: obj.suggestedAction && typeof obj.suggestedAction === 'object' ? obj.suggestedAction : null,
      };
    }
  } catch {
    // Fallback to plain text reply
  }
  return { reply: cleaned, suggestedAction: null };
}

export class HubApi {
  constructor({ onUnauthorized } = {}) {
    this.onUnauthorized = onUnauthorized || (() => {});
    this.mode = 'none'; // 'none' | 'demo' | 'live'
    this.apiUrl = (localStorage.getItem(STORAGE_KEYS.API_URL) || '').trim();
    this.token = (localStorage.getItem(STORAGE_KEYS.TOKEN) || '').trim();
    this.tokenExp = Number(localStorage.getItem(STORAGE_KEYS.TOKEN_EXP) || 0);
    this.demoGeminiKey = (localStorage.getItem(STORAGE_KEYS.DEMO_GEMINI_KEY) || '').trim();
    this.mockStore = null;
  }

  getDemoGeminiKey() {
    return this.demoGeminiKey;
  }

  setDemoGeminiKey(key) {
    this.demoGeminiKey = String(key || '').trim();
    if (this.demoGeminiKey) {
      localStorage.setItem(STORAGE_KEYS.DEMO_GEMINI_KEY, this.demoGeminiKey);
    } else {
      localStorage.removeItem(STORAGE_KEYS.DEMO_GEMINI_KEY);
    }
    return this.demoGeminiKey;
  }

  isGeminiAvailable(dashboard = null) {
    if (this.mode === 'live' && dashboard?.geminiConfigured) return true;
    return Boolean(this.demoGeminiKey);
  }

  getApiUrl() {
    return this.apiUrl;
  }

  setApiUrl(url) {
    this.apiUrl = String(url || '').trim().replace(/\/+$/, '');
    if (this.apiUrl) {
      localStorage.setItem(STORAGE_KEYS.API_URL, this.apiUrl);
    } else {
      localStorage.removeItem(STORAGE_KEYS.API_URL);
    }
    return this.apiUrl;
  }

  hasSavedLiveSession() {
    if (!this.apiUrl || !this.token) return false;
    if (this.tokenExp && Date.now() > this.tokenExp) {
      this.clearSession();
      return false;
    }
    return true;
  }

  saveSession(token, expiresAt) {
    this.token = token;
    this.tokenExp = Number(expiresAt) || Date.now() + 4 * 60 * 60 * 1000;
    localStorage.setItem(STORAGE_KEYS.TOKEN, this.token);
    localStorage.setItem(STORAGE_KEYS.TOKEN_EXP, String(this.tokenExp));
  }

  clearSession() {
    this.token = '';
    this.tokenExp = 0;
    this.mode = 'none';
    this.mockStore = null;
    localStorage.removeItem(STORAGE_KEYS.TOKEN);
    localStorage.removeItem(STORAGE_KEYS.TOKEN_EXP);
  }

  startDemo() {
    this.clearSession();
    this.mode = 'demo';
    this.mockStore = createMockDashboard();
    return structuredClone(this.mockStore);
  }

  isValidGasUrl(url) {
    if (!url) return false;
    try {
      const parsed = new URL(url);
      return parsed.protocol === 'https:' && parsed.hostname.endsWith('google.com');
    } catch {
      return false;
    }
  }

  async _fetchJson(url, options = {}) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 20000);
    try {
      const res = await fetch(url, {
        ...options,
        signal: controller.signal,
        redirect: 'follow',
      });
      const rawText = await res.text();
      let data;
      try {
        data = JSON.parse(rawText);
      } catch {
        throw new Error('Phản hồi từ server không đúng định dạng JSON. Hãy kiểm tra quyền triển khai Web App (/exec).');
      }
      if (!data || typeof data !== 'object') {
        throw new Error('Dữ liệu phản hồi không hợp lệ.');
      }
      return data;
    } catch (err) {
      if (err.name === 'AbortError') {
        throw new Error('Quá thời gian chờ phản hồi từ Apps Script.');
      }
      throw err;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async _post(payload, { requireAuth = true } = {}) {
    if (!this.isValidGasUrl(this.apiUrl)) {
      throw new Error('URL API Google Apps Script chưa hợp lệ.');
    }
    const body = { ...payload };
    if (requireAuth) {
      body.token = this.token;
    }
    const data = await this._fetchJson(this.apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(body),
    });
    if (data.code === 'UNAUTHORIZED') {
      this.clearSession();
      this.onUnauthorized(data.message || 'Phiên đăng nhập đã hết hạn.');
      const err = new Error(data.message || 'Phiên đăng nhập đã hết hạn.');
      err.code = 'UNAUTHORIZED';
      throw err;
    }
    if (!data.ok) {
      throw new Error(data.message || 'Không thể xử lý yêu cầu.');
    }
    return data;
  }

  async ping(targetUrl = this.apiUrl) {
    const url = String(targetUrl || '').trim();
    if (!this.isValidGasUrl(url)) {
      throw new Error('URL API phải bắt đầu bằng https://script.google.com/...');
    }
    const sep = url.includes('?') ? '&' : '?';
    const data = await this._fetchJson(`${url}${sep}action=ping`);
    if (!data.ok) {
      throw new Error(data.message || 'Không kết nối được tới Apps Script.');
    }
    return data;
  }

  async login(apiUrl, password) {
    const normalizedUrl = this.setApiUrl(apiUrl);
    if (!this.isValidGasUrl(normalizedUrl)) {
      throw new Error('Vui lòng nhập đúng URL Web App Google Apps Script (/exec).');
    }
    if (!password) {
      throw new Error('Vui lòng nhập mật khẩu quản trị.');
    }
    const data = await this._post(
      { action: 'login', password },
      { requireAuth: false }
    );
    this.saveSession(data.token, data.expiresAt);
    this.mode = 'live';
    return data;
  }

  async logout() {
    if (this.mode === 'live' && this.token && this.isValidGasUrl(this.apiUrl)) {
      try {
        await this._post({ action: 'logout' }, { requireAuth: true });
      } catch {
        // Proceed clearing local session even if server is unreachable
      }
    }
    this.clearSession();
  }

  async changePassword(currentPassword, newPassword) {
    if (this.mode !== 'live') {
      throw new Error('Chế độ Xem thử Demo không kết nối Apps Script thật. Hãy đăng nhập Live để đổi mật khẩu.');
    }
    return this._post(
      { action: 'changePassword', currentPassword, newPassword },
      { requireAuth: true }
    );
  }

  async getDashboard() {
    if (this.mode === 'demo') {
      this.mockStore.updatedAt = new Date().toISOString();
      return structuredClone(this.mockStore);
    }
    const sep = this.apiUrl.includes('?') ? '&' : '?';
    const url = `${this.apiUrl}${sep}action=getDashboard&token=${encodeURIComponent(this.token)}`;
    const data = await this._fetchJson(url);
    if (data.code === 'UNAUTHORIZED') {
      this.clearSession();
      this.onUnauthorized(data.message || 'Phiên đăng nhập đã hết hạn.');
      const err = new Error(data.message || 'Phiên đăng nhập đã hết hạn.');
      err.code = 'UNAUTHORIZED';
      throw err;
    }
    if (!data.ok) {
      throw new Error(data.message || 'Không tải được dữ liệu bảng điều hành.');
    }
    this.mode = 'live';
    return {
      mode: 'live',
      updatedAt: data.updatedAt || new Date().toISOString(),
      geminiConfigured: Boolean(data.geminiConfigured),
      metrics: data.metrics || {},
      tasks: Array.isArray(data.tasks) ? data.tasks : [],
      aiJobs: Array.isArray(data.aiJobs) ? data.aiJobs : [],
    };
  }

  async createTask(taskInput) {
    if (this.mode === 'demo') {
      const id = `TK-${Math.floor(700 + Math.random() * 299)}`;
      const task = {
        id,
        pillarId: taskInput.pillarId,
        title: taskInput.title.trim(),
        status: taskInput.status || 'todo',
        priority: taskInput.priority || 'medium',
        dueDate: taskInput.dueDate || '',
        note: (taskInput.note || '').trim(),
        aiAssignee: taskInput.aiAssignee || 'none',
      };
      this.mockStore.tasks.unshift(task);
      this.mockStore.updatedAt = new Date().toISOString();
      return { ok: true, task: structuredClone(task) };
    }
    return this._post({ action: 'createTask', task: taskInput });
  }

  async updateTask(taskId, patch) {
    if (this.mode === 'demo') {
      const idx = this.mockStore.tasks.findIndex((t) => t.id === taskId);
      if (idx === -1) throw new Error('Không tìm thấy tác vụ.');
      this.mockStore.tasks[idx] = {
        ...this.mockStore.tasks[idx],
        ...patch,
        id: taskId,
      };
      this.mockStore.updatedAt = new Date().toISOString();
      return { ok: true, task: structuredClone(this.mockStore.tasks[idx]) };
    }
    return this._post({ action: 'updateTask', taskId, patch });
  }

  async deleteTask(taskId) {
    if (this.mode === 'demo') {
      this.mockStore.tasks = this.mockStore.tasks.filter((t) => t.id !== taskId);
      this.mockStore.updatedAt = new Date().toISOString();
      return { ok: true, taskId };
    }
    return this._post({ action: 'deleteTask', taskId });
  }

  async toggleProductCheck(code, field, value) {
    if (this.mode === 'demo') {
      const apps = this.mockStore?.metrics?.product_lab?.apps || [];
      const app = apps.find((a) => a.code === code);
      if (!app) throw new Error('Không tìm thấy sản phẩm.');
      app[field] = Boolean(value);
      const flags = ['qaReady', 'pdfReady', 'kbReady', 'demoVideoReady', 'storeLive'];
      const doneCount = flags.filter((f) => Boolean(app[f])).length;
      app.progress = Math.round((doneCount / flags.length) * 100);
      app.stage = app.storeLive ? 'Đang bán' : app.qaReady ? (app.pdfReady ? 'Sẵn sàng phát hành' : 'Hoàn thiện PDF') : 'Đang QA';
      this.mockStore.updatedAt = new Date().toISOString();
      return { ok: true, app: structuredClone(app) };
    }
    return this._post({ action: 'updateMetric', sheetName: 'Sản phẩm & Truyền thông', key: code, value: Boolean(value) ? 1 : 0, field });
  }

  async _callBrowserGemini(message, context = {}) {
    const key = this.demoGeminiKey;
    const assistantName = String(context.assistantName || 'Elon Musk').trim() || 'Elon Musk';
    const snap = context.dashboardSnapshot || this.mockStore || {};
    const todayIso = getTodayIso();
    const activeTasks = (snap.tasks || [])
      .filter((t) => t.status !== 'done')
      .slice(0, 25)
      .map((t) => ({ id: t.id, pillarId: t.pillarId, title: t.title, status: t.status, priority: t.priority, dueDate: t.dueDate }));
    const recentJobs = (snap.aiJobs || [])
      .slice(0, 15)
      .map((j) => ({ id: j.id, jobType: j.jobType, targetApp: j.targetApp, title: j.title, status: j.status }));

    const systemText = [
      `Bạn là "${assistantName}", trợ lý điều hành thông minh của hệ sinh thái VIFUSOFT (trả lời tự nhiên bằng tiếng Việt, súc tích, thân thiện).`,
      `Bạn có thể trả lời MỌI câu hỏi: cả vận hành nội bộ VIFUSOFT, chiến lược kinh doanh, viết nội dung/kịch bản video, lẫn kiến thức chung.`,
      `Quy tắc số liệu: Khi nói về số liệu nội bộ VIFUSOFT, CHỈ dùng dữ liệu bên dưới (không tự bịa). Hôm nay là ${todayIso}.`,
      `Dữ liệu hiện tại (${this.mode === 'demo' ? 'Demo' : 'Live'}):`,
      JSON.stringify({ today: todayIso, metrics: snap.metrics || {}, activeTasks, aiJobs: recentJobs }),
      '',
      'BẮT BUỘC trả về đúng JSON hợp lệ:',
      '{"reply":"Câu trả lời tiếng Việt","suggestedAction":null hoặc {"type":"createTask|updateTaskStatus|createAiJob|openPillar|switchView","pillarId":"product_lab|media_hub|sales_orders|license_center|cskh_chatbot|finance_ops","title":"","priority":"high|medium|low","dueDate":"","note":"","taskId":"","status":"todo|in_progress|done","jobType":"video_guide|export_pdf|capture_screens|build_kb|custom_ai","targetApp":"TON_KHO_V2|BAO_TRI_TB|SO_THU_CHI|SAN_XUAT_GON|TON_KHO|VIFUSOFT","view":"3d|kanban"}}',
      'Chỉ đặt suggestedAction khác null khi người dùng yêu cầu rõ một thao tác cụ thể.',
    ].join('\n');

    const history = Array.isArray(context.history) ? context.history.slice(-8) : [];
    const contents = history
      .filter((h) => h && String(h.text || '').trim())
      .map((h) => ({
        role: h.role === 'model' ? 'model' : 'user',
        parts: [{ text: String(h.text).trim() }],
      }));
    contents.push({ role: 'user', parts: [{ text: String(message || '').trim() }] });

    const rawModel = String(context.model || 'gemini-2.5-flash').trim();
    const model = /^gemini-[a-z0-9.\-]+$/i.test(rawModel) ? rawModel : 'gemini-2.5-flash';
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 25000);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemText }] },
          contents,
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 1024,
            responseMimeType: 'application/json',
          },
        }),
        signal: controller.signal,
      });
      const json = await res.json();
      if (!res.ok) {
        const msg = json?.error?.message || `HTTP ${res.status}`;
        throw new Error(`Lỗi Gemini API: ${msg}`);
      }
      const parts = json?.candidates?.[0]?.content?.parts || [];
      const rawText = parts.map((p) => p.text || '').join('').trim();
      const parsed = parseGeminiResponseText(rawText);
      return {
        ok: true,
        engine: model,
        reply: parsed.reply || 'Gemini chưa trả về nội dung phù hợp.',
        suggestedAction: parsed.suggestedAction || null,
      };
    } catch (err) {
      if (err.name === 'AbortError') {
        throw new Error('Quá thời gian chờ phản hồi từ Gemini API.');
      }
      throw err;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async askAssistant(message, context = {}) {
    if (this.mode === 'live') {
      const res = await this._post({ action: 'assistant', message, context });
      if (res.engine === 'none' && this.demoGeminiKey) {
        return this._callBrowserGemini(message, context);
      }
      return res;
    }
    if (this.demoGeminiKey) {
      return this._callBrowserGemini(message, context);
    }
    return { ok: false, code: 'NO_GEMINI_KEY', message: 'Chưa cấu hình GEMINI_API_KEY.' };
  }

  async createAiJob(jobInput) {
    if (this.mode === 'demo') {
      const now = new Date().toISOString();
      const job = {
        id: `JOB-${Math.floor(200 + Math.random() * 799)}`,
        jobType: jobInput.jobType || 'custom_ai',
        targetApp: jobInput.targetApp || 'VIFUSOFT',
        title: String(jobInput.title || '').trim(),
        status: 'pending',
        resultUrl: '',
        createdAt: now,
        updatedAt: now,
      };
      if (!Array.isArray(this.mockStore.aiJobs)) {
        this.mockStore.aiJobs = [];
      }
      this.mockStore.aiJobs.unshift(job);
      this.mockStore.updatedAt = now;
      return { ok: true, job: structuredClone(job) };
    }
    return this._post({ action: 'createAiJob', job: jobInput });
  }

  async updateAiJob(jobId, patch) {
    if (this.mode === 'demo') {
      const list = Array.isArray(this.mockStore.aiJobs) ? this.mockStore.aiJobs : [];
      const idx = list.findIndex((j) => j.id === jobId);
      if (idx === -1) throw new Error('Không tìm thấy AI Job.');
      const now = new Date().toISOString();
      list[idx] = {
        ...list[idx],
        ...patch,
        id: jobId,
        updatedAt: now,
      };
      this.mockStore.updatedAt = now;
      return { ok: true, job: structuredClone(list[idx]) };
    }
    return this._post({ action: 'updateAiJob', jobId, patch });
  }
}
