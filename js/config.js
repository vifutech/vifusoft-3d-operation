/**
 * VIFUSOFT 3D Operational Hub — Configuration & 6 Pillars Metadata
 */

export const ASSISTANT_NAME = 'Linh Nhi';

export const STORAGE_KEYS = {
  THEME: 'vifu_hub_theme',
  API_URL: 'vifu_hub_api_url',
  TOKEN: 'vifu_hub_token',
  TOKEN_EXP: 'vifu_hub_token_exp',
  AUTO_ROTATE: 'vifu_hub_auto_rotate',
  ROTATE_SPEED: 'vifu_hub_rotate_speed',
  AUTO_REFRESH: 'vifu_hub_auto_refresh',
  REFRESH_INTERVAL: 'vifu_hub_refresh_interval',
  AUDIT_LOG: 'vifu_hub_audit_log',
  VOICE_WAKE: 'vifu_hub_voice_wake',
  VOICE_TTS: 'vifu_hub_voice_tts',
  DEMO_GEMINI_KEY: 'vifu_hub_demo_gemini_key',
  GEMINI_MODEL: 'vifu_hub_gemini_model',
  CHAT_CONVERSATIONS: 'vifu_hub_linh_nhi_chats_v1',
  CHAT_WIN_RECT: 'vifu_hub_chat_win_rect',
  CHAT_SIDEBAR_W: 'vifu_hub_chat_sidebar_w',
  VERIFIED_MODELS: 'vifu_hub_verified_gemini_models_v16',
  GLASS_SETTINGS: 'app_glass_settings_v1',
};

export function applyGlassSettings({ frost = 0.22, shine = 0.86, tint = 'auto', persist = true } = {}) {
  const root = document.documentElement;
  const f = Math.max(0, Math.min(1, Number(frost)));
  const s = Math.max(0, Math.min(1, Number(shine)));
  const allowed = ['auto', 'crystal', 'ice', 'smoke', 'navy'];
  const validTint = allowed.includes(tint) ? tint : 'auto';

  root.style.setProperty('--glass-frost', f.toFixed(2));
  root.style.setProperty('--glass-shine', s.toFixed(2));
  root.setAttribute('data-glass-tint', validTint);

  if (persist) {
    try {
      localStorage.setItem(STORAGE_KEYS.GLASS_SETTINGS, JSON.stringify({ frost: f, shine: s, tint: validTint }));
    } catch {
      // ignore storage errors
    }
  }
}

export function restoreGlassSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.GLASS_SETTINGS) || '{}');
    applyGlassSettings({ ...saved, persist: false });
  } catch {
    applyGlassSettings({ persist: false });
  }
}

export const DEFAULT_SETTINGS = {
  theme: 'light',
  autoRotate: false,
  rotateSpeed: 0.6,
  autoRefresh: false,
  refreshInterval: 300000, // 5 minutes
  assistantName: ASSISTANT_NAME,
  voiceWake: false,
  voiceTts: false,
  geminiModel: 'gemini-2.5-flash-lite',
};

export const GEMINI_MODELS = [
  { id: 'gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash-Lite', shortLabel: '2.5 Lite', freeTier: true },
  { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', shortLabel: '2.5 Flash', freeTier: true },
  { id: 'gemini-3-flash-preview', label: 'Gemini 3 Flash Preview', shortLabel: '3 Flash', freeTier: true },
  { id: 'gemini-3.1-flash-lite-preview', label: 'Gemini 3.1 Flash-Lite', shortLabel: '3.1 Lite', freeTier: true },
  { id: 'gemini-2.0-flash-lite', label: 'Gemini 2.0 Flash-Lite', shortLabel: '2.0 Lite', freeTier: true },
];

export const AI_ASSIGNEE_LABELS = {
  none: 'Tự làm',
  antigravity: 'Antigravity',
  gemini: 'Linh Nhi (Gemini)',
};

export const AI_JOB_TYPES = {
  video_guide: 'Video hướng dẫn',
  export_pdf: 'Xuất PDF hướng dẫn',
  capture_screens: 'Chụp ảnh @2x',
  build_kb: 'Cập nhật Chatbot KB',
  custom_ai: 'Tác vụ AI tự động',
};

export const AI_JOB_STATUS_LABELS = {
  pending: 'Chờ Worker',
  running: 'Đang xử lý',
  done: 'Hoàn thành',
  failed: 'Lỗi',
  cancelled: 'Đã hủy',
};

export const STATUS_LABELS = {
  todo: 'Chờ xử lý',
  in_progress: 'Đang thực hiện',
  done: 'Hoàn thành',
};

export const PRIORITY_LABELS = {
  high: 'Cao',
  medium: 'Trung bình',
  low: 'Thấp',
};

/**
 * 6 Operational Pillars matching the VIFUSOFT 1-person operational model
 */
export const PILLARS = [
  {
    id: 'product_lab',
    name: 'Sản phẩm',
    shortName: 'Sản phẩm',
    enName: 'Product Lab',
    description:
      'Tiến độ phát triển, kiểm thử chất lượng và tài liệu hướng dẫn của các app VIFUSOFT.',
    icon: 'layout-grid',
    colorHex: '#10b981',
    colorInt: 0x10b981,
    glowHex: '#34d399',
    geometryType: 'octahedron',
    order: 0,
  },
  {
    id: 'media_hub',
    name: 'Kho Nội Dung & Truyền Thông',
    shortName: 'Media Hub',
    enName: 'Media Hub',
    description:
      'Lịch đăng bài, video demo và thống kê lượt xem YouTube, Facebook, TikTok.',
    icon: 'video',
    colorHex: '#f97316',
    colorInt: 0xf97316,
    glowHex: '#fb923c',
    geometryType: 'icosahedron',
    order: 1,
  },
  {
    id: 'sales_orders',
    name: 'Bán Hàng & Đơn Hàng',
    shortName: 'Bán Hàng',
    enName: 'Sales & Orders',
    description:
      'App đã bán, doanh thu và đơn đặt hàng mới từ vifusoft.com.',
    icon: 'shopping-cart',
    colorHex: '#0284c7',
    colorInt: 0x0284c7,
    glowHex: '#38bdf8',
    geometryType: 'dodecahedron',
    order: 2,
  },
  {
    id: 'license_center',
    name: 'Cấp Key & Bản Quyền',
    shortName: 'Bản Quyền',
    enName: 'License Center',
    description:
      'Quản lý key đã cấp, hạn sử dụng và xử lý lỗi kích hoạt.',
    icon: 'key-round',
    colorHex: '#eab308',
    colorInt: 0xeab308,
    glowHex: '#fde047',
    geometryType: 'tetrahedron',
    order: 3,
  },
  {
    id: 'cskh_chatbot',
    name: 'Chăm Sóc Khách Hàng',
    shortName: 'CSKH & Bot',
    enName: 'CSKH & Chatbot',
    description:
      'Lịch sử hỏi đáp chatbot, tỷ lệ tự xử lý và ticket chờ hỗ trợ.',
    icon: 'message-square-heart',
    colorHex: '#8b5cf6',
    colorInt: 0x8b5cf6,
    glowHex: '#c4b5fd',
    geometryType: 'torusKnot',
    order: 4,
  },
  {
    id: 'finance_ops',
    name: 'Tài Chính & Hệ Thống',
    shortName: 'Tài Chính',
    enName: 'Finance & Ops',
    description:
      'Thu/chi vận hành, tên miền, công cụ AI và sao lưu mã nguồn.',
    icon: 'wallet',
    colorHex: '#d97706',
    colorInt: 0xd97706,
    glowHex: '#fbbf24',
    geometryType: 'box',
    order: 5,
  },
];

export const PILLAR_MAP = Object.fromEntries(PILLARS.map((p) => [p.id, p]));

export function getTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getNowDateTimeIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

export function isTaskOverdue(task) {
  if (!task || task.status === 'done' || !task.dueDate) return false;
  const raw = String(task.dueDate).trim();
  if (raw.includes('T')) {
    return raw.slice(0, 16) < getNowDateTimeIso();
  }
  return raw.slice(0, 10) < getTodayIso();
}

export function formatCurrencyVND(value) {
  const n = Number(value) || 0;
  return new Intl.NumberFormat('vi-VN').format(Math.round(n)) + ' đ';
}

export function formatNumber(value) {
  return new Intl.NumberFormat('vi-VN').format(Number(value) || 0);
}

export function formatDateVN(iso) {
  if (!iso) return '—';
  const raw = String(iso).trim();
  const [datePart, timePart] = raw.split('T');
  const parts = String(datePart || '').slice(0, 10).split('-');
  if (parts.length !== 3) return raw;
  const base = `${parts[2]}/${parts[1]}/${parts[0]}`;
  if (timePart) {
    return `${base} ${timePart.slice(0, 5)}`;
  }
  return base;
}

export function normalizeVN(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}
