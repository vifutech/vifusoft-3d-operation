/**
 * VIFUSOFT 3D Operational Hub — Auth & API Client
 * Supports both live Google Apps Script Web App (/exec) and local Demo Mode.
 * IMPORTANT: POST requests use Content-Type: text/plain;charset=utf-8 to avoid CORS preflight failures on GAS.
 */

import { ASSISTANT_NAME, GEMINI_MODELS, PILLAR_MAP, STORAGE_KEYS, getTodayIso } from './config.js?v=25';
import { createMockDashboard } from './mockData.js?v=25';
import { extractVifuAction } from './chatRenderer.js?v=25';

function buildLinhNhiTaskSystemPrompt({ todayIso, snapshot }) {
  return [
    `Em tên là ${ASSISTANT_NAME} — trợ lý AI thực thi tác vụ của VIFUSOFT Operational Hub.`,
    'XƯNG HÔ: Xưng "em", gọi người dùng là "anh".',
    'CHẾ ĐỘ THỰC THI TÁC VỤ (LƯU TRỰC TIẾP VÀO Ô GOOGLE SHEET):',
    '- Hoàn thành trọn vẹn, chi tiết toàn văn nội dung công việc được giao (nghiên cứu, dịch thuật, viết bài, kế hoạch...).',
    '- Trình bày bằng văn bản sạch theo đề mục đánh số (1., 2., 3.), CHỮ IN HOA cho tiêu đề lớn và dấu • hoặc - cho gạch đầu dòng.',
    '- KHÔNG kẻ bảng Markdown (|---|---|), KHÔNG dùng ký hiệu ###, **, ~~ và KHÔNG sinh khối ```chart, ```svg, ```file hay ```vifu-action.',
    '- Với dịch thuật hoặc đối chiếu nhiều cột: xuống dòng từng câu/mục rõ ràng để đọc mượt trực tiếp trong Google Sheets.',
    `Hôm nay là ${todayIso}. Dữ liệu tham chiếu (nếu liên quan tới VIFUSOFT):`,
    JSON.stringify(snapshot),
  ].join('\n');
}

function buildLinhNhiSystemPrompt({ todayIso, modeLabel, snapshot }) {
  return [
    `Em tên là ${ASSISTANT_NAME} — trợ lý AI điều hành thông minh của hệ sinh thái VIFUSOFT 3D Operational Hub.`,
    'XƯNG HÔ & PHONG CÁCH: Luôn xưng "em" và gọi người dùng là "anh". Trả lời tự nhiên bằng tiếng Việt, ngắn gọn, chuyên nghiệp, gần gũi, rõ ràng.',
    '',
    'THỨ TỰ ƯU TIÊN TRẢ LỜI (BẮT BUỘC):',
    '1. ƯU TIÊN DỮ LIỆU APP VIFUSOFT TRƯỚC: Mọi câu hỏi liên quan đến công việc, tiến độ, hạn hoàn thành, việc trễ hạn, 6 trụ cột (Sản phẩm, Media Hub, Bán Hàng, Bản Quyền, CSKH & Bot, Tài Chính), doanh thu, đơn hàng, key bản quyền, lượt xem kênh truyền thông, chatbot, tài chính... em PHẢI đối chiếu dữ liệu thực bên dưới trước (tuyệt đối không tự bịa số liệu).',
    '2. SUY LUẬN TỔNG QUÁT CỦA GEMINI: Nếu câu hỏi không có trong dữ liệu app (kiến thức chung, tư vấn, viết nội dung, dịch thuật, lập trình, phân tích tệp/ảnh đính kèm, vẽ biểu đồ, sơ đồ SVG, tạo tài liệu...), em vận dụng toàn bộ năng lực Gemini để hỗ trợ anh tốt nhất.',
    '',
    'KHẢ NĂNG ĐỊNH DẠNG & TẠO TÀI NGUYÊN (dùng trực tiếp Markdown, KHÔNG bọc toàn bộ phản hồi trong JSON):',
    '- Định dạng tự nhiên: VIẾT HOA tiêu đề khi cần, **in đậm**, *in nghiêng*, ~~gạch ngang~~, `mã nội tuyến`, danh sách, bảng biểu Markdown, trích dẫn `>`, khối code.',
    '- Vẽ biểu đồ (cột, cột ngang, đường, tròn, donut): xuất đúng khối fenced ```chart chứa JSON:',
    '  ```chart',
    '  {"type":"bar","title":"Tiêu đề","labels":["A","B"],"datasets":[{"label":"Nhóm 1","data":[10,20]}]}',
    '  ```',
    '  (Hỗ trợ type: bar | horizontalBar | line | pie | donut).',
    '- Vẽ sơ đồ, lưu đồ, mindmap, kiến trúc hoặc tạo hình minh họa vector đẹp mắt: xuất khối fenced ```svg với thẻ `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500">...</svg>` chi tiết, thẩm mỹ, màu sắc hài hòa, font `Be Vietnam Pro, sans-serif` (giao diện sẽ tự hiển thị trực quan kèm nút tải SVG và PNG @2x).',
    '- Tạo file tài liệu để anh tải về máy (.doc, .csv, .md, .txt, .html, .json, .pdf, .js, .css, .gs...): xuất khối fenced ```file:ten_file.ext (ví dụ ```file:bao-cao-thang.doc hoặc ```file:danh-sach-viec.csv).',
    '  • Với `.doc` hoặc `.pdf`: viết nội dung Markdown sạch đẹp hoặc HTML hoàn chỉnh — app tự định dạng chuẩn A4 tiếng Việt.',
    '  • Với `.csv`: viết dữ liệu phân cách bằng dấu phẩy chuẩn UTF-8.',
    '- Thao tác trực tiếp trên app (chỉ khi anh yêu cầu rõ ràng tạo việc, hoàn thành việc, mở cụm phòng ban, chuyển 3D/Kanban): thêm ở CUỐI cùng một khối fenced ```vifu-action JSON hợp lệ:',
    '  ```vifu-action',
    '  {"type":"createTask|updateTaskStatus|openPillar|switchView","pillarId":"product_lab|media_hub|sales_orders|license_center|cskh_chatbot|finance_ops","title":"","priority":"high|medium|low","dueDate":"","note":"","taskId":"","status":"todo|in_progress|done","view":"3d|kanban"}',
    '  ```',
    '- KHÔNG nhắc tới AI_Jobs hay Antigravity Worker; em là trợ lý trực tiếp phục vụ anh.',
    '',
    `Hôm nay là ${todayIso}. Dữ liệu hiện tại (${modeLabel}):`,
    JSON.stringify(snapshot),
  ].join('\n');
}

function buildCompactSnapshot(snap = {}, todayIso = getTodayIso()) {
  const activeTasks = (snap.tasks || [])
    .filter((t) => t.status !== 'done')
    .slice(0, 30)
    .map((t) => ({ id: t.id, pillarId: t.pillarId, title: t.title, status: t.status, priority: t.priority, dueDate: t.dueDate }));
  const doneCount = (snap.tasks || []).filter((t) => t.status === 'done').length;
  return {
    today: todayIso,
    totalTasks: (snap.tasks || []).length,
    doneTasks: doneCount,
    metrics: snap.metrics || {},
    activeTasks,
  };
}

function isFreeTierTextModel(modelName) {
  const id = String(modelName || '').replace(/^models\//, '').toLowerCase();
  if (!id.startsWith('gemini-')) return false;
  if (/(embedding|aqa|imagen|veo|tts|live|native-audio|audio-preview|robotics|computer-use|image-generation|flash-image|image|banana|omni|whisper|bison|gecko|gemma|learnlm|deep-research|gemini-1\.)/.test(id)) {
    return false;
  }
  // Exclude known paid-only flagship tiers while keeping Flash / Flash-Lite / Hydrogen
  if (/(-pro-|-pro$|carbon|neon|ultra)/.test(id)) {
    return false;
  }
  return true;
}

function formatModelLabel(id) {
  const known = GEMINI_MODELS.find((m) => m.id === id);
  if (known) return known.label;
  return id
    .replace(/^gemini-/i, 'Gemini ')
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function buildUserParts(message, attachments = []) {
  const textChunks = [];
  const inlineParts = [];
  (Array.isArray(attachments) ? attachments : []).forEach((att) => {
    if (!att) return;
    if (att.kind === 'text' && att.data) {
      textChunks.push(`[Tệp đính kèm: ${att.name}]\n${att.data}\n[/Tệp đính kèm]`);
    } else if (att.kind === 'inline' && att.data && att.mimeType) {
      inlineParts.push({
        inlineData: {
          mimeType: att.mimeType,
          data: att.data,
        },
      });
    }
  });
  const mainText = String(message || '').trim();
  if (mainText) textChunks.push(mainText);
  else if (inlineParts.length) textChunks.push('Anh gửi tệp/ảnh này, Linh Nhi phân tích giúp anh nhé.');
  return [{ text: textChunks.join('\n\n') }, ...inlineParts];
}

export function formatTaskResultForSheet(rawText) {
  const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
  const out = [];
  const sepRe = /^\s*\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?\s*$/;
  const stripInline = (s) =>
    String(s || '')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/~~([^~]+)~~/g, '$1')
      .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, '$1$2')
      .replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,!?:;]|$)/g, '$1$2')
      .trim();
  const parseCells = (line) =>
    line
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map(stripInline);

  for (let i = 0; i < lines.length; i++) {
    const cur = lines[i];
    const next = lines[i + 1];
    if (cur && cur.includes('|') && next !== undefined && sepRe.test(next)) {
      const headers = parseCells(cur);
      i += 2;
      let rowNum = 1;
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        const vals = parseCells(lines[i]);
        if (headers.length >= 3 && vals.length === headers.length) {
          out.push(`${rowNum}.`);
          headers.forEach((h, idx) => {
            if (vals[idx]) out.push(`   - ${h}: ${vals[idx]}`);
          });
        } else {
          const joined = vals
            .map((v, idx) => (headers[idx] && vals.length > 2 ? `${headers[idx]}: ${v}` : v))
            .filter(Boolean)
            .join(' — ');
          if (joined) out.push(`• ${joined}`);
        }
        rowNum++;
        i++;
      }
      i--;
      out.push('');
      continue;
    }

    let line = cur;
    if (/^\s*```vifu-action/i.test(line)) {
      while (i < lines.length && !/^\s*```\s*$/.test(lines[i + 1] || '')) i++;
      i++;
      continue;
    }
    if (/^\s*#{1,6}\s+/.test(line)) {
      line = line.replace(/^\s*#{1,6}\s+/, '').trim();
    } else if (/^\s*[-*]\s+/.test(line)) {
      line = line.replace(/^\s*[-*]\s+/, '• ');
    }
    line = line
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/~~([^~]+)~~/g, '$1')
      .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, '$1$2')
      .replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,!?:;]|$)/g, '$1$2');
    out.push(line);
  }

  return out
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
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
    const data = await this._post({ action: 'getDashboard' }, { requireAuth: true });
    this.mode = 'live';
    return {
      mode: 'live',
      updatedAt: data.updatedAt || new Date().toISOString(),
      geminiConfigured: Boolean(data.geminiConfigured),
      availableModels: Array.isArray(data.availableModels) ? data.availableModels : null,
      metrics: data.metrics || {},
      tasks: Array.isArray(data.tasks) ? data.tasks : [],
      aiJobs: Array.isArray(data.aiJobs) ? data.aiJobs : [],
    };
  }

  _genUniqueDemoId(list, prefix, min = 700, span = 299) {
    const existing = new Set((list || []).map((x) => String(x.id || '')));
    for (let i = 0; i < 60; i++) {
      const candidate = `${prefix}-${Math.floor(min + Math.random() * span)}`;
      if (!existing.has(candidate)) return candidate;
    }
    return `${prefix}-${Date.now().toString().slice(-6)}`;
  }

  async createTask(taskInput) {
    if (this.mode === 'demo') {
      const id = this._genUniqueDemoId(this.mockStore.tasks, 'TK', 1000, 8999);
      const task = {
        id,
        pillarId: taskInput.pillarId,
        title: taskInput.title.trim(),
        status: taskInput.status || 'todo',
        priority: taskInput.priority || 'medium',
        dueDate: taskInput.dueDate || '',
        note: (taskInput.note || '').trim(),
        aiAssignee: taskInput.aiAssignee || 'none',
        aiResult: String(taskInput.aiResult || ''),
      };
      this.mockStore.tasks.unshift(task);
      this.mockStore.updatedAt = new Date().toISOString();
      return { ok: true, id, task: structuredClone(task) };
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
      return { ok: true, id: taskId, task: structuredClone(this.mockStore.tasks[idx]) };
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
    return this._post({ action: 'updateProductMatrix', code, field, value: Boolean(value) });
  }

  async _invokeBrowserModel(model, systemText, contents, timeoutMs = 45000) {
    const key = this.demoGeminiKey;
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemText }] },
          contents,
          generationConfig: {
            temperature: 0.55,
            maxOutputTokens: 8192,
          },
        }),
        signal: controller.signal,
      });
      const json = await res.json().catch(() => ({}));
      return { ok: res.ok, status: res.status, json };
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async _callBrowserGemini(message, context = {}) {
    const snap = context.dashboardSnapshot || this.mockStore || {};
    const todayIso = getTodayIso();
    const isTaskMode = context?.mode === 'task';
    const compactSnap = buildCompactSnapshot(snap, todayIso);
    const systemText = isTaskMode
      ? buildLinhNhiTaskSystemPrompt({ todayIso, snapshot: compactSnap })
      : buildLinhNhiSystemPrompt({
          todayIso,
          modeLabel: this.mode === 'demo' ? 'Demo' : 'Live',
          snapshot: compactSnap,
        });

    const history = Array.isArray(context.history) ? context.history.slice(-10) : [];
    const contents = history
      .filter((h) => h && String(h.text || '').trim())
      .map((h) => ({
        role: h.role === 'model' ? 'model' : 'user',
        parts: [{ text: String(h.text).trim() }],
      }));
    contents.push({
      role: 'user',
      parts: buildUserParts(message, context.attachments),
    });

    const rawModel = String(context.model || GEMINI_MODELS[0].id).trim();
    const preferred = /^gemini-[a-z0-9.\-]+$/i.test(rawModel) ? rawModel : GEMINI_MODELS[0].id;
    const fallbackIds = Array.isArray(context.fallbackModels) && context.fallbackModels.length
      ? context.fallbackModels
      : GEMINI_MODELS.map((m) => m.id);
    const tryOrder = [...new Set([preferred, ...fallbackIds, ...GEMINI_MODELS.map((m) => m.id)])].slice(0, 6);
    const tried = new Set();

    const tryModelList = async (modelsToTry) => {
      let errMsg = '';
      for (const model of modelsToTry) {
        if (tried.has(model)) continue;
        tried.add(model);
        // Retry once after 800ms on transient 503 high-demand spikes
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const { ok, status, json } = await this._invokeBrowserModel(model, systemText, contents);
            if (ok) {
              const parts = json?.candidates?.[0]?.content?.parts || [];
              const rawText = parts.map((p) => p.text || '').join('').trim();
              const { cleanText, suggestedAction } = extractVifuAction(rawText);
              return {
                done: true,
                result: {
                  ok: true,
                  engine: model,
                  fallbackUsed: model !== preferred,
                  reply: cleanText || 'Em chưa nhận được nội dung phản hồi phù hợp từ Gemini. Anh thử diễn đạt lại giúp em nhé.',
                  suggestedAction: isTaskMode ? null : suggestedAction,
                },
              };
            }
            const msg = json?.error?.message || `HTTP ${status}`;
            errMsg = `Lỗi Gemini API (${model}, HTTP ${status}): ${msg}`;
            if (status === 503 && attempt === 0) {
              await new Promise((r) => setTimeout(r, 800));
              continue;
            }
            const canFallback =
              status === 503 ||
              status === 500 ||
              status === 502 ||
              status === 504 ||
              status === 429 ||
              status === 404 ||
              status === 403;
            if (!canFallback) {
              throw new Error(errMsg);
            }
            break;
          } catch (err) {
            if (err.name === 'AbortError') {
              errMsg = `Quá thời gian chờ model ${model}.`;
              break;
            }
            errMsg = err.message || String(err);
            if (!/(HTTP (403|404|429|500|502|503|504)|Quá thời gian)/i.test(errMsg)) {
              throw err;
            }
            if (/HTTP 503/i.test(errMsg) && attempt === 0) {
              await new Promise((r) => setTimeout(r, 800));
              continue;
            }
            break;
          }
        }
      }
      return { done: false, lastErrMsg: errMsg };
    };

    let attemptRes = await tryModelList(tryOrder);
    if (attemptRes.done) return attemptRes.result;

    // Last resort: dynamically discover live Free Tier models from the user's API key
    try {
      const listRes = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
        headers: { 'x-goog-api-key': this.demoGeminiKey },
      });
      if (listRes.ok) {
        const listJson = await listRes.json().catch(() => ({}));
        const extra = (listJson.models || [])
          .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
          .map((m) => String(m.name || '').replace(/^models\//, ''))
          .filter((id) => isFreeTierTextModel(id) && !tried.has(id))
          .slice(0, 4);
        if (extra.length) {
          attemptRes = await tryModelList(extra);
          if (attemptRes.done) return attemptRes.result;
        }
      }
    } catch {
      // keep original error
    }

    throw new Error(attemptRes.lastErrMsg || 'Các model Gemini Free Tier đang quá tải tạm thời. Anh thử lại sau vài giây nhé.');
  }

  async _probeBrowserModels() {
    const key = this.demoGeminiKey;
    if (!key) throw new Error('Chưa có Gemini API Key cục bộ để kiểm tra.');
    const listRes = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
      headers: { 'x-goog-api-key': key },
    });
    const listJson = await listRes.json().catch(() => ({}));
    if (!listRes.ok) {
      throw new Error(listJson?.error?.message || `Không lấy được danh sách model (HTTP ${listRes.status}).`);
    }
    const discovered = (listJson.models || [])
      .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .filter(isFreeTierTextModel);

    const curatedIds = GEMINI_MODELS.map((m) => m.id);
    const mergedIds = [];
    curatedIds.forEach((id) => {
      if (!discovered.length || discovered.includes(id)) {
        if (!mergedIds.includes(id)) mergedIds.push(id);
      }
    });
    discovered.forEach((id) => {
      if (mergedIds.length < 8 && /(flash|hydrogen)/i.test(id) && !mergedIds.includes(id)) {
        mergedIds.push(id);
      }
    });
    if (!mergedIds.length) {
      curatedIds.forEach((id) => mergedIds.push(id));
    }

    const available = mergedIds.map((id) => ({
      id,
      label: formatModelLabel(id),
      shortLabel: id.replace(/^gemini-/i, ''),
      freeTier: true,
    }));
    return { ok: true, available, blocked: [] };
  }

  async probeFreeModels() {
    if (this.mode === 'live') {
      try {
        const res = await this._post({ action: 'probeModels' });
        if (res.engine === 'none' && this.demoGeminiKey) {
          return this._probeBrowserModels();
        }
        return res;
      } catch (err) {
        if (this.demoGeminiKey) return this._probeBrowserModels();
        throw err;
      }
    }
    if (this.demoGeminiKey) {
      return this._probeBrowserModels();
    }
    return { ok: false, code: 'NO_GEMINI_KEY', message: 'Chưa cấu hình Gemini API Key để kiểm tra model.' };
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

  async executeGeminiTask(task, { model, fallbackModels, dashboardSnapshot } = {}) {
    const pillar = PILLAR_MAP[task.pillarId] || { name: task.pillarId || 'Chung' };
    const cleanNote = String(task.note || '')
      .replace(/^\[(AI:\s*(Antigravity|Gemini))\]\s*/i, '')
      .trim();
    const prompt = [
      'Anh giao cho em (Linh Nhi) tự động thực hiện trọn vẹn công việc dưới đây để lưu thẳng vào cột Kết quả AI trên Google Sheet:',
      `- Tiêu đề công việc: ${task.title}`,
      `- Phòng ban: ${pillar.name}`,
      task.dueDate ? `- Hạn hoàn thành: ${task.dueDate}` : '',
      `- Yêu cầu chi tiết: ${cleanNote || 'Thực hiện phân tích và đề xuất đầy đủ dựa trên tiêu đề công việc.'}`,
      '',
      'QUY TẮC ĐỊNH DẠNG KẾT QUẢ (CHỈ ÁP DỤNG KHI LƯU VÀO GOOGLE SHEET):',
      '- Thực hiện đầy đủ, chi tiết toàn văn nội dung (nghiên cứu, dịch thuật, bài viết, kịch bản hoặc kế hoạch hoàn chỉnh), KHÔNG tóm tắt qua loa.',
      '- KHÔNG kẻ bảng Markdown (|---|---|), KHÔNG dùng khối ```chart, ```svg, ```file hay ```vifu-action trong phần kết quả này.',
      '- Hạn chế ký hiệu rối mắt (###, **, *). Dùng CHỮ IN HOA hoặc số thứ tự (1., 2., 3.) làm tiêu đề và dấu • hoặc - để gạch đầu dòng sạch sẽ.',
      '- Nếu là dịch thuật, đối chiếu song ngữ hoặc so sánh nhiều cột: trình bày theo từng câu/đoạn xuống dòng rõ ràng (ví dụ: Câu 1 -> Tiếng gốc -> Phiên âm -> Dịch nghĩa) để mở trong Google Sheet đọc dễ như văn bản thường.',
    ]
      .filter(Boolean)
      .join('\n');

    const res = await this.askAssistant(prompt, {
      mode: 'task',
      model: model || GEMINI_MODELS[0].id,
      fallbackModels: fallbackModels || GEMINI_MODELS.map((m) => m.id),
      history: [],
      dashboardSnapshot,
    });
    if (res && res.ok && res.reply) {
      res.reply = formatTaskResultForSheet(res.reply);
    }
    return res;
  }

  async createAiJob(jobInput) {
    if (this.mode === 'demo') {
      const now = new Date().toISOString();
      if (!Array.isArray(this.mockStore.aiJobs)) {
        this.mockStore.aiJobs = [];
      }
      const job = {
        id: this._genUniqueDemoId(this.mockStore.aiJobs, 'JOB', 1000, 8999),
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
