/**
 * VIFUSOFT 3D Operational Hub — Google Apps Script Backend Template (V8)
 *
 * HƯỚNG DẪN NHANH:
 * 1. Mở Google Sheets mới (múi giờ Asia/Ho_Chi_Minh, ngôn ngữ/locale hỗ trợ dấu ';' trong công thức).
 * 2. Vào Tiện ích mở rộng -> Apps Script -> dán toàn bộ file này vào Code.gs.
 * 3. Chạy hàm setupSpreadsheet() 1 lần để tự tạo cấu trúc 5 sheet chuẩn tiếng Việt.
 * 4. Chạy hàm setupAdminPassword('MAT_KHAU_MANH_CUA_BAN') 1 lần (sau đó XÓA mật khẩu khỏi editor!).
 * 5. Triển khai -> Triển khai mới -> Ứng dụng web (Web App):
 *      - Thực thi dưới dạng: Tôi (Me)
 *      - Ai có quyền truy cập: Bất kỳ ai (Anyone)
 * 6. Dán URL /exec vào màn hình Đăng nhập hoặc Cài đặt trên frontend.
 *
 * BẢO MẬT:
 * - Không lưu mật khẩu dạng thô. Script Properties chỉ giữ ADMIN_PASSWORD_SALT và ADMIN_PASSWORD_HASH (SHA-256).
 * - Session token tạm lưu trong CacheService (hết hạn sau 4 giờ).
 */

const SESSION_TTL_SECONDS = 4 * 60 * 60; // 4 giờ
const MAX_LOGIN_FAILURES = 5;
const LOGIN_LOCK_SECONDS = 10 * 60; // 10 phút
const AI_SNAPSHOT_CACHE_KEY = 'dashboard_ai_snap_v1';
const AI_SNAPSHOT_TTL_SECONDS = 45;
const MAX_AI_RESULT_CHARS = 48000;
const ALLOWED_TASK_STATUSES = ['todo', 'in_progress', 'done'];
const ALLOWED_TASK_PRIORITIES = ['high', 'medium', 'low'];
const PRODUCT_MATRIX_FIELDS = ['qaReady', 'pdfReady', 'kbReady', 'demoVideoReady', 'storeLive'];

function sanitizeErrorMessage_(err) {
  const raw = err && err.message ? String(err.message) : String(err || 'Lỗi không xác định.');
  return raw
    .replace(/AIza[A-Za-z0-9_\-]+/g, '[REDACTED_KEY]')
    .replace(/key=[^&\s"']+/gi, 'key=[REDACTED]');
}

function escapeSheetText_(val) {
  const str = String(val === undefined || val === null ? '' : val);
  if (!str) return '';
  if (/^[=+\-@]/.test(str.trimStart())) {
    return "'" + str;
  }
  return str;
}

function invalidateAiSnapshotCache_() {
  try {
    CacheService.getScriptCache().remove(AI_SNAPSHOT_CACHE_KEY);
  } catch (err) {
    // ignore
  }
}

function parseBoolCell_(val) {
  if (val === true) return true;
  const s = String(val === undefined || val === null ? '' : val).trim().toLowerCase();
  return s === 'true' || s === 'yes' || s === '1' || s === 'x' || s === 'ok';
}

function generateUniqueId_(sh, prefix) {
  const existing = {};
  if (sh && sh.getLastRow() > 1) {
    const vals = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
    vals.forEach((r) => {
      const k = String(r[0] || '').trim();
      if (k) existing[k] = true;
    });
  }
  for (let i = 0; i < 40; i++) {
    const digits = 1000 + Math.floor(Math.random() * 9000);
    const candidate = prefix + '-' + digits;
    if (!existing[candidate]) return candidate;
  }
  for (let i = 0; i < 40; i++) {
    const digits = 100000 + Math.floor(Math.random() * 900000);
    const candidate = prefix + '-' + digits;
    if (!existing[candidate]) return candidate;
  }
  return prefix + '-' + String(Date.now()).slice(-6);
}

function parseDueDateCell_(raw, tz) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const dtMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (dtMatch) {
    const y = Number(dtMatch[1]);
    const mo = Number(dtMatch[2]) - 1;
    const d = Number(dtMatch[3]);
    const hh = Number(dtMatch[4]);
    const mm = Number(dtMatch[5]);
    if (tz === 'Asia/Ho_Chi_Minh') {
      return new Date(Date.UTC(y, mo, d, hh - 7, mm, 0));
    }
    return new Date(y, mo, d, hh, mm, 0);
  }
  const dMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dMatch) {
    const y = Number(dMatch[1]);
    const mo = Number(dMatch[2]) - 1;
    const d = Number(dMatch[3]);
    if (tz === 'Asia/Ho_Chi_Minh') {
      return new Date(Date.UTC(y, mo, d, 23 - 7, 59, 0));
    }
    return new Date(y, mo, d, 23, 59, 0);
  }
  return escapeSheetText_(s);
}

function ensureProductMediaColumns_(sh) {
  if (sh.getMaxColumns() < 10) {
    sh.insertColumnsAfter(sh.getMaxColumns(), 10 - sh.getMaxColumns());
  }
  const extraHeaders = [
    { col: 8, label: 'QA sẵn sàng' },
    { col: 9, label: 'Video Demo' },
    { col: 10, label: 'Đang bán' },
  ];
  extraHeaders.forEach((h) => {
    if (!sh.getRange(1, h.col).getValue()) {
      sh.getRange(1, h.col)
        .setValue(h.label)
        .setFontFamily('Calibri')
        .setFontSize(11)
        .setFontWeight('bold')
        .setFontColor('#FFFFFF')
        .setBackground('#0D3360')
        .setHorizontalAlignment('center')
        .setVerticalAlignment('middle');
    }
  });
}

const SHEETS = {
  OVERVIEW: 'Tổng quan',
  TASKS: 'Công việc',
  PRODUCT_MEDIA: 'Sản phẩm & Truyền thông',
  SALES_LICENSE: 'Đơn hàng & Bản quyền',
  CSKH_FINANCE: 'CSKH & Tài chính',
  AI_JOBS: 'AI_Jobs',
};

const PILLAR_IDS = [
  { id: 'product_lab', label: 'Sản phẩm' },
  { id: 'media_hub', label: 'Kho Nội Dung & Truyền Thông' },
  { id: 'sales_orders', label: 'Bán Hàng & Đơn Hàng' },
  { id: 'license_center', label: 'Cấp Key & Bản Quyền' },
  { id: 'cskh_chatbot', label: 'Chăm Sóc Khách Hàng' },
  { id: 'finance_ops', label: 'Tài Chính & Hệ Thống' },
];

/**
 * Menu quản trị an toàn trên Google Sheets
 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('VIFUSOFT Hub')
    .addItem('Khởi tạo / Chuẩn hóa 6 Sheet', 'setupSpreadsheet')
    .addItem('Kiểm tra cấu hình bảo mật', 'checkSecuritySetup')
    .addItem('Kiểm tra kết nối Gemini AI', 'testGeminiConnection')
    .addItem('Cài lịch Báo cáo đầu ngày (08:00)', 'setupDailyBriefingTrigger')
    .addItem('Gửi thử Báo cáo đầu ngày ngay', 'sendDailyBriefing')
    .addToUi();
}

/**
 * Lưu khóa Gemini API an toàn trong Script Properties (chạy 1 lần trong Editor rồi xóa khóa khỏi code).
 */
function setupGeminiApiKey(apiKey) {
  const cleaned = String(apiKey || '').trim();
  if (!cleaned || cleaned.length < 20) {
    throw new Error('GEMINI_API_KEY không hợp lệ.');
  }
  PropertiesService.getScriptProperties().setProperty('GEMINI_API_KEY', cleaned);
  Logger.log('Đã lưu GEMINI_API_KEY vào Script Properties.');
}

/**
 * Tùy chọn: cấu hình Telegram Bot để nhận Báo cáo đầu ngày lúc 08:00.
 */
function setupTelegramAlert(botToken, chatId) {
  PropertiesService.getScriptProperties().setProperties({
    TELEGRAM_BOT_TOKEN: String(botToken || '').trim(),
    TELEGRAM_CHAT_ID: String(chatId || '').trim(),
  });
  Logger.log('Đã lưu cấu hình Telegram Bot.');
}

/**
 * Kiểm tra trạng thái mật khẩu hash trong Script Properties
 */
function checkSecuritySetup() {
  const props = PropertiesService.getScriptProperties();
  const hasHash = Boolean(props.getProperty('ADMIN_PASSWORD_HASH'));
  const hasSalt = Boolean(props.getProperty('ADMIN_PASSWORD_SALT'));
  const hasGemini = Boolean(props.getProperty('GEMINI_API_KEY'));
  const hasTelegram = Boolean(props.getProperty('TELEGRAM_BOT_TOKEN') && props.getProperty('TELEGRAM_CHAT_ID'));
  const lines = [
    hasHash && hasSalt
      ? 'OK: Đã cấu hình mật khẩu quản trị (SHA-256).'
      : 'THIẾU: Chạy setupAdminPassword("MatKhauManh") để bảo mật đăng nhập.',
    hasGemini
      ? 'OK: Đã cấu hình GEMINI_API_KEY (Trợ lý Linh Nhi Live).'
      : 'THIẾU: Chạy setupGeminiApiKey("AIza...") để kích hoạt Gemini Free Tier cho Linh Nhi.',
    hasTelegram
      ? 'OK: Đã cấu hình Telegram Bot báo cáo đầu ngày.'
      : 'Tùy chọn: Chưa cấu hình Telegram Bot (vẫn gửi Email nếu bật trigger 08:00).',
  ];
  const msg = lines.join('\n');
  Logger.log(msg);
  try {
    SpreadsheetApp.getUi().alert('Kiểm tra cấu hình VIFUSOFT Hub', msg, SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (err) {
    // Chạy từ Editor không có UI context
  }
}

function testGeminiConnection() {
  const res = handleAssistant_(
    'Chào bạn, hãy xác nhận ngắn gọn trong 1 câu rằng bạn đang kết nối thành công với Google Apps Script của VIFUSOFT.',
    { assistantName: 'Linh Nhi', history: [] }
  );
  const msg = res.ok ? 'THÀNH CÔNG (' + (res.engine || 'gemini') + '):\n' + res.reply : 'LỖI:\n' + (res.message || 'Không rõ lỗi');
  Logger.log(msg);
  try {
    SpreadsheetApp.getUi().alert('Kiểm tra Gemini AI', msg, SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (err) {
    // Chạy từ Editor không có UI context
  }
  return res;
}

/**
 * Chạy 1 lần trong Apps Script Editor để băm & lưu mật khẩu quản trị vào Script Properties.
 * Ví dụ gọi thủ công từ hàm tạm: setupAdminPassword('ThayBangMatKhauManh@2026');
 * Sau khi chạy xong, hãy xóa mật khẩu khỏi code!
 */
function setupAdminPassword(plainPassword) {
  if (!plainPassword || String(plainPassword).trim().length < 8) {
    throw new Error('Mật khẩu quản trị phải có tối thiểu 8 ký tự.');
  }
  const salt = Utilities.getUuid().replace(/-/g, '');
  const hash = computeSha256Hex_(salt + ':' + String(plainPassword));
  const props = PropertiesService.getScriptProperties();
  props.setProperties({
    ADMIN_PASSWORD_SALT: salt,
    ADMIN_PASSWORD_HASH: hash,
    AUTH_EPOCH: String(Date.now()),
  });
  Logger.log('Đã lưu ADMIN_PASSWORD_SALT, ADMIN_PASSWORD_HASH và AUTH_EPOCH thành công.');
}

/**
 * Khởi tạo / chuẩn hóa 5 sheet tiếng Việt chuẩn font Calibri 10-11pt.
 * Tất cả công thức Google Sheets đều dùng dấu ';' theo quy chuẩn VIFUSOFT.
 */
function setupSpreadsheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('Không tìm thấy Google Sheet gắn với script.');

  // 1. Sheet Tổng quan
  const shOverview = ensureSheet_(ss, SHEETS.OVERVIEW, [
    'Mã trụ cột',
    'Tên trụ cột',
    'Tổng việc',
    'Đã hoàn thành',
    'Đang thực hiện',
    'Chờ xử lý',
    'Trễ hạn',
    'Tỷ lệ hoàn thành',
  ]);
  shOverview.getRange(2, 1, PILLAR_IDS.length, 8).setValues(
    PILLAR_IDS.map((p, idx) => {
      const r = idx + 2;
      return [
        p.id,
        p.label,
        `=COUNTIF('${SHEETS.TASKS}'!$B$2:$B; A${r})`,
        `=COUNTIFS('${SHEETS.TASKS}'!$B$2:$B; A${r}; '${SHEETS.TASKS}'!$D$2:$D; "done")`,
        `=COUNTIFS('${SHEETS.TASKS}'!$B$2:$B; A${r}; '${SHEETS.TASKS}'!$D$2:$D; "in_progress")`,
        `=COUNTIFS('${SHEETS.TASKS}'!$B$2:$B; A${r}; '${SHEETS.TASKS}'!$D$2:$D; "todo")`,
        `=COUNTIFS('${SHEETS.TASKS}'!$B$2:$B; A${r}; '${SHEETS.TASKS}'!$D$2:$D; "<>done"; '${SHEETS.TASKS}'!$F$2:$F; "<"&NOW(); '${SHEETS.TASKS}'!$F$2:$F; "<>")`,
        `=IFERROR(D${r}/C${r}; 0)`,
      ];
    })
  );
  shOverview.getRange(2, 8, PILLAR_IDS.length, 1).setNumberFormat('0%');

  // 2. Sheet Công việc
  const shTasks = ensureSheet_(ss, SHEETS.TASKS, [
    'Mã tác vụ',
    'Mã trụ cột',
    'Tiêu đề tác vụ',
    'Trạng thái',
    'Mức ưu tiên',
    'Hạn hoàn thành',
    'Ghi chú',
    'Cập nhật lúc',
    'Kết quả AI',
  ]);
  ensureTasksResultHeader_(shTasks);

  // 3. Sheet Sản phẩm & Truyền thông (10 cột tương thích ngược)
  const shPm = ensureSheet_(ss, SHEETS.PRODUCT_MEDIA, [
    'Nhóm',
    'Mã chỉ số',
    'Tên hiển thị',
    'Giá trị số',
    'PDF sẵn sàng',
    'KB sẵn sàng',
    'Ghi chú / Giai đoạn',
    'QA sẵn sàng',
    'Video Demo',
    'Đang bán',
  ]);
  ensureProductMediaColumns_(shPm);
  if (shPm.getLastRow() === 1) {
    shPm.getRange(2, 1, 5, 10).setValues([
      ['media_hub', 'youtubeViews', 'Lượt xem YouTube', 0, '', '', 'Tổng views kênh YouTube', '', '', ''],
      ['media_hub', 'facebookViews', 'Lượt xem Facebook', 0, '', '', 'Tổng views Fanpage / Reels', '', '', ''],
      ['media_hub', 'tiktokViews', 'Lượt xem TikTok', 0, '', '', 'Tổng views TikTok', '', '', ''],
      ['media_hub', 'scheduledPosts', 'Bài viết lên lịch', 0, '', '', 'Số bài sắp đăng', '', '', ''],
      ['media_hub', 'demoVideos', 'Video demo sản phẩm', 0, '', '', 'Tổng số video demo', '', '', ''],
    ]);
  }

  // 4. Sheet Đơn hàng & Bản quyền
  const shSl = ensureSheet_(ss, SHEETS.SALES_LICENSE, [
    'Nhóm',
    'Mã chỉ số',
    'Tên hiển thị',
    'Giá trị số',
    'Ghi chú',
  ]);
  if (shSl.getLastRow() === 1) {
    shSl.getRange(2, 1, 8, 5).setValues([
      ['sales_orders', 'appsSold', 'Số app đã bán', 0, 'Cộng dồn trong tháng'],
      ['sales_orders', 'revenueMonth', 'Doanh thu tháng (VNĐ)', 0, 'Không gồm hoàn tiền'],
      ['sales_orders', 'websiteOrders', 'Đơn từ vifusoft.com', 0, 'Tổng đơn phát sinh'],
      ['sales_orders', 'pendingOrders', 'Đơn chờ xác nhận', 0, 'Cần đối chiếu chuyển khoản'],
      ['license_center', 'totalKeysIssued', 'Tổng key đã cấp', 0, 'Tất cả file Sheet'],
      ['license_center', 'activeKeys', 'Key đang hoạt động', 0, 'Bản quyền hợp lệ'],
      ['license_center', 'expiringSoon', 'Key sắp hết hạn (15 ngày)', 0, 'Cần gửi nhắc gia hạn'],
      ['license_center', 'activationErrors', 'Lỗi kích hoạt', 0, 'Ticket lỗi bản quyền'],
    ]);
  }

  // 5. Sheet CSKH & Tài chính
  const shCf = ensureSheet_(ss, SHEETS.CSKH_FINANCE, [
    'Nhóm',
    'Mã chỉ số',
    'Tên hiển thị',
    'Giá trị số',
    'Giá trị chữ',
    'Ghi chú',
  ]);
  if (shCf.getLastRow() === 1) {
    shCf.getRange(2, 1, 10, 6).setValues([
      ['cskh_chatbot', 'totalInquiries', 'Số lượt hỏi chatbot', 0, '', 'Tổng lượt hỏi tháng'],
      ['cskh_chatbot', 'botResolvedRate', 'Tỷ lệ bot tự giải quyết (%)', 0, '', 'Đơn vị %'],
      ['cskh_chatbot', 'adminTickets', 'Ticket cần admin xử lý', 0, '', 'Cần phản hồi trực tiếp'],
      ['cskh_chatbot', 'avgReplyMinutes', 'Thời gian phản hồi TB (phút)', 0, '', ''],
      ['finance_ops', 'monthlyRevenue', 'Doanh thu tháng (VNĐ)', 0, '', ''],
      ['finance_ops', 'monthlyExpense', 'Chi phí vận hành tháng (VNĐ)', 0, '', ''],
      ['finance_ops', 'aiToolsCost', 'Chi phí công cụ AI (VNĐ)', 0, '', ''],
      ['finance_ops', 'domainStatus', 'Trạng thái tên miền', 0, 'Hoạt động bình thường', 'vifusoft.com'],
      ['finance_ops', 'backupStatus', 'Trạng thái sao lưu mã nguồn', 0, 'Ổn định', 'GitHub'],
      ['finance_ops', 'lastBackupDate', 'Ngày sao lưu gần nhất', 0, '', 'Định dạng yyyy-MM-dd'],
    ]);
  }

  // 6. Sheet AI_Jobs (Execution Plane queue for Antigravity / Local Worker)
  ensureSheet_(ss, SHEETS.AI_JOBS, [
    'Mã Job',
    'Loại tác vụ',
    'Sản phẩm',
    'Yêu cầu chi tiết',
    'Trạng thái',
    'Link kết quả',
    'Tạo lúc',
    'Cập nhật lúc',
  ]);

  SpreadsheetApp.flush();
}

function ensureSheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
  }
  const range = sh.getRange(1, 1, 1, headers.length);
  range.setValues([headers]);
  range
    .setFontFamily('Calibri')
    .setFontSize(11)
    .setFontWeight('bold')
    .setFontColor('#FFFFFF')
    .setBackground('#0D3360')
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle');
  sh.setRowHeight(1, 30);
  sh.setFrozenRows(1);
  sh.getDataRange().setFontFamily('Calibri');
  headers.forEach((_, idx) => {
    sh.setColumnWidth(idx + 1, idx === 2 ? 260 : 155);
  });
  return sh;
}

/* ==================== HTTP HANDLERS ==================== */

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    const action = String(params.action || 'ping');

    if (action === 'ping') {
      return jsonResponse_({
        ok: true,
        service: 'VIFUSOFT 3D Operational Hub API',
        apiVersion: 'v15',
        serverTime: new Date().toISOString(),
        passwordConfigured: Boolean(PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD_HASH')),
      });
    }

    if (action === 'getDashboard' || action === 'getPendingJobs') {
      return jsonResponse_({
        ok: false,
        code: 'METHOD_NOT_ALLOWED',
        message: 'Vì lý do bảo mật, không truyền token qua GET URL. Vui lòng sử dụng phương thức POST.',
      });
    }

    return jsonResponse_({ ok: false, message: 'Hành động không được hỗ trợ.' });
  } catch (err) {
    return jsonResponse_({ ok: false, message: sanitizeErrorMessage_(err) });
  }
}

function doPost(e) {
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const body = JSON.parse(raw);
    const action = String(body.action || '');

    if (action === 'login') {
      return handleLogin_(body.password);
    }

    if (!verifySessionToken_(body.token)) {
      return jsonResponse_({
        ok: false,
        code: 'UNAUTHORIZED',
        message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.',
      });
    }

    if (action === 'logout') {
      revokeSessionToken_(body.token);
      return jsonResponse_({ ok: true });
    }

    if (action === 'getDashboard') {
      return jsonResponse_(buildDashboardPayload_());
    }

    if (action === 'getPendingJobs') {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      const pending = readAiJobs_(ss).filter((j) => j.status === 'pending');
      return jsonResponse_({ ok: true, jobs: pending });
    }

    if (action === 'assistant') {
      return jsonResponse_(handleAssistant_(body.message, body.context || {}));
    }

    if (action === 'probeModels') {
      return jsonResponse_(handleProbeModels_());
    }

    const lock = LockService.getScriptLock();
    if (!lock.tryLock(10000)) {
      return jsonResponse_({
        ok: false,
        code: 'LOCK_BUSY',
        message: 'Hệ thống đang lưu dữ liệu trước đó, anh vui lòng thử lại sau vài giây.',
      });
    }
    try {
      if (action === 'createTask') {
        return jsonResponse_(createTask_(body.task || {}));
      }
      if (action === 'updateTask') {
        return jsonResponse_(updateTask_(body.taskId, body.patch || {}));
      }
      if (action === 'deleteTask') {
        return jsonResponse_(deleteTask_(body.taskId));
      }
      if (action === 'updateMetric') {
        return jsonResponse_(updateMetric_(body.sheetName, body.key, body.value));
      }
      if (action === 'updateProductMatrix') {
        return jsonResponse_(updateProductMatrix_(body.code, body.field, body.value));
      }
      if (action === 'createAiJob') {
        return jsonResponse_(createAiJob_(body.job || {}));
      }
      if (action === 'updateAiJob') {
        return jsonResponse_(updateAiJob_(body.jobId, body.patch || {}));
      }
      if (action === 'claimNextAiJob') {
        return jsonResponse_(claimNextAiJob_());
      }
      if (action === 'changePassword') {
        return jsonResponse_(handleChangePassword_(body.currentPassword, body.newPassword));
      }
      return jsonResponse_({ ok: false, message: 'Hành động không hợp lệ.' });
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return jsonResponse_({ ok: false, message: sanitizeErrorMessage_(err) });
  }
}

/* ==================== AUTH & SESSION ==================== */

function handleLogin_(password) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) {
    return jsonResponse_({
      ok: false,
      message: 'Hệ thống đang xử lý đăng nhập khác, anh thử lại sau giây lát.',
    });
  }
  try {
    const cache = CacheService.getScriptCache();
    const failKey = 'vifu_login_fails';
    const fails = Number(cache.get(failKey) || 0);
    if (fails >= MAX_LOGIN_FAILURES) {
      return jsonResponse_({
        ok: false,
        message: 'Thử sai quá nhiều lần. Vui lòng chờ 10 phút rồi thử lại.',
      });
    }

    const props = PropertiesService.getScriptProperties();
    const salt = props.getProperty('ADMIN_PASSWORD_SALT');
    const storedHash = props.getProperty('ADMIN_PASSWORD_HASH');
    if (!salt || !storedHash) {
      return jsonResponse_({
        ok: false,
        message: 'Backend chưa cấu hình mật khẩu. Hãy chạy setupAdminPassword() trong Apps Script Editor.',
      });
    }

    const candidateHash = computeSha256Hex_(salt + ':' + String(password || ''));
    if (!constantTimeEqual_(candidateHash, storedHash)) {
      cache.put(failKey, String(fails + 1), LOGIN_LOCK_SECONDS);
      return jsonResponse_({
        ok: false,
        message: 'Mật khẩu quản trị không chính xác.',
      });
    }

    cache.remove(failKey);
    const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
    const now = Date.now();
    const expiresAt = now + SESSION_TTL_SECONDS * 1000;
    cache.put('vifu_sess_' + token, JSON.stringify({ exp: expiresAt, iat: now }), SESSION_TTL_SECONDS);

    return jsonResponse_({
      ok: true,
      token: token,
      expiresAt: expiresAt,
    });
  } finally {
    lock.releaseLock();
  }
}

function handleChangePassword_(currentPassword, newPassword) {
  const props = PropertiesService.getScriptProperties();
  const salt = props.getProperty('ADMIN_PASSWORD_SALT');
  const storedHash = props.getProperty('ADMIN_PASSWORD_HASH');
  if (!salt || !storedHash) {
    return {
      ok: false,
      message: 'Backend chưa cấu hình mật khẩu. Hãy chạy setupAdminPassword() trong Apps Script Editor.',
    };
  }
  const candidateHash = computeSha256Hex_(salt + ':' + String(currentPassword || ''));
  if (!constantTimeEqual_(candidateHash, storedHash)) {
    return {
      ok: false,
      message: 'Mật khẩu hiện tại không chính xác.',
    };
  }
  const next = String(newPassword || '');
  if (next.trim().length < 8) {
    return {
      ok: false,
      message: 'Mật khẩu mới phải có tối thiểu 8 ký tự.',
    };
  }
  const newSalt = Utilities.getUuid().replace(/-/g, '');
  const newHash = computeSha256Hex_(newSalt + ':' + next);
  const newEpoch = Date.now();
  props.setProperties({
    ADMIN_PASSWORD_SALT: newSalt,
    ADMIN_PASSWORD_HASH: newHash,
    AUTH_EPOCH: String(newEpoch),
  });
  // Issue fresh token for the current admin session so they stay logged in while old sessions expire
  const newToken = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  const expiresAt = newEpoch + SESSION_TTL_SECONDS * 1000;
  CacheService.getScriptCache().put(
    'vifu_sess_' + newToken,
    JSON.stringify({ exp: expiresAt, iat: newEpoch }),
    SESSION_TTL_SECONDS
  );
  return {
    ok: true,
    token: newToken,
    expiresAt: expiresAt,
    message: 'Đã đổi mật khẩu đăng nhập thành công. Các thiết bị khác đã bị đăng xuất.',
  };
}

function verifySessionToken_(token) {
  if (!token || String(token).length < 24) return false;
  const cache = CacheService.getScriptCache();
  const val = cache.get('vifu_sess_' + String(token));
  if (!val) return false;
  let exp = 0;
  let iat = 0;
  try {
    const parsed = JSON.parse(val);
    if (parsed && typeof parsed === 'object') {
      exp = Number(parsed.exp) || 0;
      iat = Number(parsed.iat) || 0;
    } else {
      exp = Number(val) || 0;
    }
  } catch (err) {
    exp = Number(val) || 0;
  }
  if (!Number.isFinite(exp) || Date.now() >= exp) return false;
  const epoch = Number(PropertiesService.getScriptProperties().getProperty('AUTH_EPOCH') || 0);
  if (epoch > 0 && iat < epoch) return false;
  return true;
}

function revokeSessionToken_(token) {
  if (!token) return;
  CacheService.getScriptCache().remove('vifu_sess_' + String(token));
}

function computeSha256Hex_(input) {
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, input, Utilities.Charset.UTF_8);
  return digest
    .map((b) => {
      const v = b < 0 ? b + 256 : b;
      return ('0' + v.toString(16)).slice(-2);
    })
    .join('');
}

function constantTimeEqual_(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/* ==================== DATA READ / WRITE ==================== */

function buildDashboardPayload_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const tz = ss.getSpreadsheetTimeZone() || 'Asia/Ho_Chi_Minh';

  const tasks = readTasks_(ss, tz);
  const metrics = {
    product_lab: { totalApps: 0, releasedApps: 0, apps: [] },
    media_hub: { youtubeViews: 0, facebookViews: 0, tiktokViews: 0, scheduledPosts: 0, demoVideos: 0 },
    sales_orders: { appsSold: 0, revenueMonth: 0, websiteOrders: 0, pendingOrders: 0 },
    license_center: { totalKeysIssued: 0, activeKeys: 0, expiringSoon: 0, activationErrors: 0 },
    cskh_chatbot: { totalInquiries: 0, botResolvedRate: 0, adminTickets: 0, avgReplyMinutes: 0 },
    finance_ops: {
      monthlyRevenue: 0,
      monthlyExpense: 0,
      aiToolsCost: 0,
      domainStatus: '',
      backupStatus: '',
      lastBackupDate: '',
    },
  };

  // Sheet Sản phẩm & Truyền thông (tương thích ngược 7 cột -> 10 cột)
  const shPm = ss.getSheetByName(SHEETS.PRODUCT_MEDIA);
  if (shPm && shPm.getLastRow() > 1) {
    const pmCols = Math.min(Math.max(shPm.getLastColumn(), 7), 10);
    const rows = shPm.getRange(2, 1, shPm.getLastRow() - 1, pmCols).getValues();
    rows.forEach((r) => {
      const group = String(r[0] || '').trim();
      const key = String(r[1] || '').trim();
      if (group === 'product_lab' && key) {
        const qaReady = pmCols >= 8 ? parseBoolCell_(r[7]) : false;
        const pdfReady = parseBoolCell_(r[4]);
        const kbReady = parseBoolCell_(r[5]);
        const demoVideoReady = pmCols >= 9 ? parseBoolCell_(r[8]) : false;
        const storeLive = pmCols >= 10 ? parseBoolCell_(r[9]) : false;
        const progress = Number(r[3]) || 0;
        metrics.product_lab.apps.push({
          code: key,
          progress: progress,
          qaReady: qaReady,
          pdfReady: pdfReady,
          kbReady: kbReady,
          demoVideoReady: demoVideoReady,
          storeLive: storeLive,
          stage: String(r[6] || ''),
        });
        metrics.product_lab.totalApps++;
        if (progress >= 100 || storeLive) metrics.product_lab.releasedApps++;
      } else if (group === 'media_hub' && key in metrics.media_hub) {
        metrics.media_hub[key] = Number(r[3]) || 0;
      }
    });
  }

  // Sheet Đơn hàng & Bản quyền
  const shSl = ss.getSheetByName(SHEETS.SALES_LICENSE);
  if (shSl && shSl.getLastRow() > 1) {
    const rows = shSl.getRange(2, 1, shSl.getLastRow() - 1, 5).getValues();
    rows.forEach((r) => {
      const group = String(r[0] || '').trim();
      const key = String(r[1] || '').trim();
      if (metrics[group] && key in metrics[group]) {
        metrics[group][key] = Number(r[3]) || 0;
      }
    });
  }

  // Sheet CSKH & Tài chính
  const shCf = ss.getSheetByName(SHEETS.CSKH_FINANCE);
  if (shCf && shCf.getLastRow() > 1) {
    const rows = shCf.getRange(2, 1, shCf.getLastRow() - 1, 6).getValues();
    rows.forEach((r) => {
      const group = String(r[0] || '').trim();
      const key = String(r[1] || '').trim();
      if (!metrics[group] || !(key in metrics[group])) return;
      if (key === 'domainStatus' || key === 'backupStatus' || key === 'lastBackupDate') {
        const val = r[4];
        metrics[group][key] =
          val instanceof Date ? Utilities.formatDate(val, tz, 'yyyy-MM-dd') : String(val || '');
      } else {
        metrics[group][key] = Number(r[3]) || 0;
      }
    });
  }

  const geminiConfigured = Boolean(PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY'));
  return {
    ok: true,
    updatedAt: new Date().toISOString(),
    geminiConfigured: geminiConfigured,
    availableModels: geminiConfigured ? getCachedVerifiedModels_() : [],
    metrics: metrics,
    tasks: tasks,
    aiJobs: readAiJobs_(ss),
  };
}

function readAiJobs_(ss) {
  const sh = ss.getSheetByName(SHEETS.AI_JOBS);
  if (!sh || sh.getLastRow() <= 1) return [];
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 8).getValues();
  return rows
    .filter((r) => r[0] || r[3])
    .map((r) => ({
      id: String(r[0] || ''),
      jobType: String(r[1] || 'custom_ai'),
      targetApp: String(r[2] || 'VIFUSOFT'),
      title: String(r[3] || ''),
      status: String(r[4] || 'pending'),
      resultUrl: String(r[5] || ''),
      createdAt: r[6] instanceof Date ? r[6].toISOString() : String(r[6] || ''),
      updatedAt: r[7] instanceof Date ? r[7].toISOString() : String(r[7] || ''),
    }))
    .reverse();
}

function createAiJob_(input) {
  const rawTitle = String(input.title || '').trim();
  if (!rawTitle) return { ok: false, message: 'Thiếu nội dung yêu cầu AI Job.' };
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEETS.AI_JOBS);
  if (!sh) {
    sh = ensureSheet_(ss, SHEETS.AI_JOBS, [
      'Mã Job',
      'Loại tác vụ',
      'Sản phẩm',
      'Yêu cầu chi tiết',
      'Trạng thái',
      'Link kết quả',
      'Tạo lúc',
      'Cập nhật lúc',
    ]);
  }
  const id = generateUniqueId_(sh, 'JOB');
  const nowIso = new Date().toISOString();
  const safeTitle = escapeSheetText_(rawTitle);
  const job = {
    id: id,
    jobType: String(input.jobType || 'custom_ai'),
    targetApp: String(input.targetApp || 'VIFUSOFT'),
    title: rawTitle,
    status: 'pending',
    resultUrl: '',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  sh.appendRow([job.id, escapeSheetText_(job.jobType), escapeSheetText_(job.targetApp), safeTitle, job.status, '', job.createdAt, job.updatedAt]);
  return { ok: true, id: job.id, job: job };
}

function claimNextAiJob_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(SHEETS.AI_JOBS);
  if (!sh || sh.getLastRow() <= 1) return { ok: true, job: null };

  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 8).getValues();
  const idx = rows.findIndex((r) => String(r[4] || '').trim() === 'pending');
  if (idx === -1) return { ok: true, job: null };

  const rowIdx = idx + 2;
  const r = rows[idx];
  const nowIso = new Date().toISOString();
  sh.getRange(rowIdx, 5).setValue('running');
  sh.getRange(rowIdx, 8).setValue(nowIso);

  const jobId = String(r[0] || '');
  const titleStr = String(r[3] || '');
  const m = titleStr.match(/\[(TK-\d+)\]/i);
  if (m && m[1]) {
    updateTask_(m[1].toUpperCase(), { status: 'in_progress' });
  }

  return {
    ok: true,
    job: {
      id: jobId,
      jobType: String(r[1] || 'custom_ai'),
      targetApp: String(r[2] || 'VIFUSOFT'),
      title: titleStr,
      status: 'running',
      resultUrl: String(r[5] || ''),
      createdAt: r[6] instanceof Date ? r[6].toISOString() : String(r[6] || ''),
      updatedAt: nowIso,
    },
  };
}

function updateAiJob_(jobId, patch) {
  if (!jobId) return { ok: false, message: 'Thiếu mã AI Job.' };
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(SHEETS.AI_JOBS);
  if (!sh || sh.getLastRow() <= 1) return { ok: false, message: 'Không tìm thấy AI Job.' };

  const ids = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
  const rowOffset = ids.findIndex((r) => String(r[0]) === String(jobId));
  if (rowOffset === -1) return { ok: false, message: 'Không tìm thấy mã job: ' + jobId };

  const rowIdx = rowOffset + 2;
  const current = sh.getRange(rowIdx, 1, 1, 8).getValues()[0];
  const nowIso = new Date().toISOString();
  const nextJobType = escapeSheetText_(patch.jobType !== undefined ? String(patch.jobType) : String(current[1] || ''));
  const nextTargetApp = escapeSheetText_(patch.targetApp !== undefined ? String(patch.targetApp) : String(current[2] || ''));
  const nextTitle = escapeSheetText_(patch.title !== undefined ? String(patch.title).trim() : String(current[3] || ''));
  const nextStatus = patch.status !== undefined ? String(patch.status) : String(current[4] || '');
  const nextResultUrl = escapeSheetText_(patch.resultUrl !== undefined ? String(patch.resultUrl).trim() : String(current[5] || ''));
  sh.getRange(rowIdx, 1, 1, 8).setValues([
    [
      current[0],
      nextJobType,
      nextTargetApp,
      nextTitle,
      nextStatus,
      nextResultUrl,
      current[6],
      nowIso,
    ],
  ]);

  // Sync back to linked Task if title contains [TK-xxxx]
  const m = String(current[3] || '').match(/\[(TK-\d+)\]/i);
  if (m && m[1] && patch.status !== undefined) {
    const taskId = m[1].toUpperCase();
    if (nextStatus === 'running') {
      updateTask_(taskId, { status: 'in_progress' });
    } else if (nextStatus === 'done') {
      const summary = String(patch.summary || patch.resultUrl || '').trim();
      updateTask_(taskId, {
        status: 'done',
        aiResult: summary || ('Gravity đã hoàn thành job ' + jobId + '.'),
      });
    } else if (nextStatus === 'failed') {
      updateTask_(taskId, {
        status: 'in_progress',
        aiResult: '[Lỗi tự động xử lý] Gravity không hoàn thành job ' + jobId,
      });
    }
  }

  return { ok: true, id: jobId };
}

function readTasks_(ss, tz) {
  const sh = ss.getSheetByName(SHEETS.TASKS);
  if (!sh || sh.getLastRow() <= 1) return [];
  const rowCount = sh.getLastRow() - 1;
  const colCount = Math.min(Math.max(sh.getLastColumn(), 8), 9);
  const rows = sh.getRange(2, 1, rowCount, colCount).getValues();
  const dueFormats = sh.getRange(2, 6, rowCount, 1).getNumberFormats();
  return rows
    .map((r, idx) => ({ r, fmt: String((dueFormats[idx] && dueFormats[idx][0]) || '') }))
    .filter(({ r }) => r[0] || r[2])
    .map(({ r, fmt }) => {
      let dueStr = '';
      if (r[5] instanceof Date) {
        const hhmm = Utilities.formatDate(r[5], tz, 'HH:mm');
        const hasExplicitTimeFormat = /hh|mm/i.test(fmt.replace(/yyyy|yy|mm(?=-|\/|$)/gi, (m) => (m.toLowerCase() === 'mm' ? '' : m)));
        const hasTime = hasExplicitTimeFormat ? /hh/i.test(fmt) : (hhmm !== '00:00' && hhmm !== '23:59');
        dueStr = hasTime
          ? Utilities.formatDate(r[5], tz, "yyyy-MM-dd'T'HH:mm")
          : Utilities.formatDate(r[5], tz, 'yyyy-MM-dd');
      } else {
        const raw = String(r[5] || '').trim();
        dueStr = raw.indexOf('T') !== -1 ? raw.slice(0, 16) : raw.slice(0, 10);
      }
      const noteStr = String(r[6] || '');
      let aiAssignee = 'none';
      if (noteStr.indexOf('[AI: Antigravity]') !== -1) aiAssignee = 'antigravity';
      else if (noteStr.indexOf('[AI: Gemini]') !== -1) aiAssignee = 'gemini';
      return {
        id: String(r[0] || ''),
        pillarId: String(r[1] || ''),
        title: String(r[2] || ''),
        status: ALLOWED_TASK_STATUSES.indexOf(String(r[3] || '')) !== -1 ? String(r[3]) : 'todo',
        priority: ALLOWED_TASK_PRIORITIES.indexOf(String(r[4] || '')) !== -1 ? String(r[4]) : 'medium',
        dueDate: dueStr,
        note: noteStr,
        aiAssignee: aiAssignee,
        aiResult: colCount >= 9 ? String(r[8] || '') : '',
      };
    });
}

function ensureTasksResultHeader_(sh) {
  if (sh.getMaxColumns() < 9) {
    sh.insertColumnsAfter(sh.getMaxColumns(), 9 - sh.getMaxColumns());
  }
  if (!sh.getRange(1, 9).getValue()) {
    sh.getRange(1, 9)
      .setValue('Kết quả AI')
      .setFontFamily('Calibri')
      .setFontSize(11)
      .setFontWeight('bold')
      .setFontColor('#FFFFFF')
      .setBackground('#0D3360')
      .setHorizontalAlignment('center')
      .setVerticalAlignment('middle');
  }
}

function sanitizeAiResult_(val) {
  const s = String(val === undefined || val === null ? '' : val);
  if (s.length <= MAX_AI_RESULT_CHARS) return escapeSheetText_(s);
  return escapeSheetText_(
    s.slice(0, MAX_AI_RESULT_CHARS) +
      '\n\n[Đã rút gọn do vượt giới hạn 50.000 ký tự/ô của Google Sheets]'
  );
}

function syncAiTagInNote_(noteText, aiAssignee) {
  let clean = String(noteText || '')
    .replace(/^\[(AI:\s*(Antigravity|Gemini))\]\s*/i, '')
    .trim();
  if (aiAssignee === 'antigravity') {
    return ('[AI: Antigravity] ' + clean).trim();
  }
  if (aiAssignee === 'gemini') {
    return ('[AI: Gemini] ' + clean).trim();
  }
  return clean;
}

function createTask_(input) {
  const rawTitle = String(input.title || '').trim();
  const pillarId = String(input.pillarId || '').trim();
  if (!rawTitle) return { ok: false, message: 'Thiếu tiêu đề công việc.' };
  if (!PILLAR_IDS.some((p) => p.id === pillarId)) return { ok: false, message: 'Mã trụ cột không hợp lệ.' };

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const tz = ss.getSpreadsheetTimeZone() || 'Asia/Ho_Chi_Minh';
  const sh = ss.getSheetByName(SHEETS.TASKS);
  if (!sh) return { ok: false, message: 'Chưa có sheet Công việc. Hãy chạy setupSpreadsheet().' };
  ensureTasksResultHeader_(sh);

  const id = generateUniqueId_(sh, 'TK');
  const nowIso = new Date().toISOString();
  const aiAssignee = String(input.aiAssignee || 'none').trim();
  const rawNote = syncAiTagInNote_(input.note || '', aiAssignee);
  const rawStatus = String(input.status || 'todo').trim();
  const status = ALLOWED_TASK_STATUSES.indexOf(rawStatus) !== -1 ? rawStatus : 'todo';
  const rawPriority = String(input.priority || 'medium').trim();
  const priority = ALLOWED_TASK_PRIORITIES.indexOf(rawPriority) !== -1 ? rawPriority : 'medium';
  const dueDateStr = String(input.dueDate || '').trim();
  const dueCell = parseDueDateCell_(dueDateStr, tz);
  const aiResult = sanitizeAiResult_(input.aiResult || '');

  sh.appendRow([
    id,
    pillarId,
    escapeSheetText_(rawTitle),
    status,
    priority,
    dueCell,
    escapeSheetText_(rawNote),
    nowIso,
    aiResult,
  ]);
  if (dueCell instanceof Date) {
    sh.getRange(sh.getLastRow(), 6).setNumberFormat(dueDateStr.indexOf('T') !== -1 ? 'yyyy-mm-dd hh:mm' : 'yyyy-mm-dd');
  }
  invalidateAiSnapshotCache_();
  return {
    ok: true,
    id: id,
    task: {
      id: id,
      pillarId: pillarId,
      title: rawTitle,
      status: status,
      priority: priority,
      dueDate: dueDateStr,
      note: rawNote,
      aiAssignee: aiAssignee,
      aiResult: String(input.aiResult || ''),
    },
  };
}

function updateTask_(taskId, patch) {
  if (!taskId) return { ok: false, message: 'Thiếu mã tác vụ.' };
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const tz = ss.getSpreadsheetTimeZone() || 'Asia/Ho_Chi_Minh';
  const sh = ss.getSheetByName(SHEETS.TASKS);
  if (!sh || sh.getLastRow() <= 1) return { ok: false, message: 'Không tìm thấy tác vụ.' };
  ensureTasksResultHeader_(sh);

  const ids = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
  const rowOffset = ids.findIndex((r) => String(r[0]) === String(taskId));
  if (rowOffset === -1) return { ok: false, message: 'Không tìm thấy mã tác vụ: ' + taskId };

  const rowIdx = rowOffset + 2;
  const current = sh.getRange(rowIdx, 1, 1, 9).getValues()[0];
  let nextNote = patch.note !== undefined ? String(patch.note).trim() : String(current[6] || '');
  if (patch.aiAssignee !== undefined) {
    nextNote = syncAiTagInNote_(nextNote, String(patch.aiAssignee || 'none').trim());
  }

  let nextStatus = String(current[3] || 'todo');
  if (patch.status !== undefined) {
    const candidateStatus = String(patch.status).trim();
    if (ALLOWED_TASK_STATUSES.indexOf(candidateStatus) === -1) {
      return { ok: false, message: 'Trạng thái công việc không hợp lệ.' };
    }
    nextStatus = candidateStatus;
  }

  let nextPriority = String(current[4] || 'medium');
  if (patch.priority !== undefined) {
    const candidatePriority = String(patch.priority).trim();
    if (ALLOWED_TASK_PRIORITIES.indexOf(candidatePriority) === -1) {
      return { ok: false, message: 'Mức ưu tiên không hợp lệ.' };
    }
    nextPriority = candidatePriority;
  }

  let nextPillar = current[1];
  if (patch.pillarId !== undefined) {
    const candidatePillar = String(patch.pillarId).trim();
    if (!PILLAR_IDS.some((p) => p.id === candidatePillar)) {
      return { ok: false, message: 'Mã trụ cột không hợp lệ.' };
    }
    nextPillar = candidatePillar;
  }

  let nextDue = current[5];
  let dueFormat = '';
  if (patch.dueDate !== undefined) {
    const rawDue = String(patch.dueDate || '').trim();
    nextDue = parseDueDateCell_(rawDue, tz);
    if (nextDue instanceof Date) {
      dueFormat = rawDue.indexOf('T') !== -1 ? 'yyyy-mm-dd hh:mm' : 'yyyy-mm-dd';
    }
  }

  const nextTitle = escapeSheetText_(patch.title !== undefined ? String(patch.title).trim() : String(current[2] || ''));
  const nextAiResult = patch.aiResult !== undefined ? sanitizeAiResult_(patch.aiResult) : sanitizeAiResult_(current[8] || '');

  sh.getRange(rowIdx, 1, 1, 9).setValues([
    [
      current[0],
      nextPillar,
      nextTitle,
      nextStatus,
      nextPriority,
      nextDue,
      escapeSheetText_(nextNote),
      new Date().toISOString(),
      nextAiResult,
    ],
  ]);
  if (dueFormat) {
    sh.getRange(rowIdx, 6).setNumberFormat(dueFormat);
  }
  invalidateAiSnapshotCache_();
  return { ok: true, id: taskId };
}

function deleteTask_(taskId) {
  if (!taskId) return { ok: false, message: 'Thiếu mã tác vụ.' };
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(SHEETS.TASKS);
  if (!sh || sh.getLastRow() <= 1) return { ok: false, message: 'Không tìm thấy tác vụ.' };

  const ids = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
  const rowOffset = ids.findIndex((r) => String(r[0]) === String(taskId));
  if (rowOffset === -1) return { ok: false, message: 'Không tìm thấy mã tác vụ: ' + taskId };

  sh.deleteRow(rowOffset + 2);
  invalidateAiSnapshotCache_();
  return { ok: true, id: taskId };
}

function updateProductMatrix_(code, field, value) {
  const cleanCode = String(code || '').trim();
  const cleanField = String(field || '').trim();
  if (!cleanCode) return { ok: false, message: 'Thiếu mã sản phẩm.' };
  if (PRODUCT_MATRIX_FIELDS.indexOf(cleanField) === -1) {
    return { ok: false, message: 'Trường ma trận sản phẩm không hợp lệ: ' + cleanField };
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(SHEETS.PRODUCT_MEDIA);
  if (!sh || sh.getLastRow() <= 1) return { ok: false, message: 'Chưa có dữ liệu sản phẩm.' };
  ensureProductMediaColumns_(sh);

  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 10).getValues();
  const idx = rows.findIndex(
    (r) => String(r[0] || '').trim() === 'product_lab' && String(r[1] || '').trim() === cleanCode
  );
  if (idx === -1) return { ok: false, message: 'Không tìm thấy sản phẩm: ' + cleanCode };

  const rowIdx = idx + 2;
  const r = rows[idx];
  const flags = {
    qaReady: parseBoolCell_(r[7]),
    pdfReady: parseBoolCell_(r[4]),
    kbReady: parseBoolCell_(r[5]),
    demoVideoReady: parseBoolCell_(r[8]),
    storeLive: parseBoolCell_(r[9]),
  };
  flags[cleanField] = Boolean(value);

  const doneCount = PRODUCT_MATRIX_FIELDS.filter((f) => Boolean(flags[f])).length;
  const progress = Math.round((doneCount / PRODUCT_MATRIX_FIELDS.length) * 100);
  const stage = flags.storeLive
    ? 'Đang bán'
    : flags.qaReady
    ? flags.pdfReady
      ? 'Sẵn sàng phát hành'
      : 'Hoàn thiện PDF'
    : 'Đang QA';

  sh.getRange(rowIdx, 4, 1, 7).setValues([
    [
      progress,
      flags.pdfReady ? 1 : 0,
      flags.kbReady ? 1 : 0,
      stage,
      flags.qaReady ? 1 : 0,
      flags.demoVideoReady ? 1 : 0,
      flags.storeLive ? 1 : 0,
    ],
  ]);
  invalidateAiSnapshotCache_();
  return {
    ok: true,
    app: {
      code: cleanCode,
      progress: progress,
      qaReady: flags.qaReady,
      pdfReady: flags.pdfReady,
      kbReady: flags.kbReady,
      demoVideoReady: flags.demoVideoReady,
      storeLive: flags.storeLive,
      stage: stage,
    },
  };
}

function updateMetric_(sheetName, key, value) {
  const allowed = [SHEETS.PRODUCT_MEDIA, SHEETS.SALES_LICENSE, SHEETS.CSKH_FINANCE];
  if (allowed.indexOf(sheetName) === -1) {
    return { ok: false, message: 'Tên sheet không được phép cập nhật.' };
  }
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(sheetName);
  if (!sh || sh.getLastRow() <= 1) return { ok: false, message: 'Sheet trống.' };

  const rows = sh.getRange(2, 2, sh.getLastRow() - 1, 1).getValues();
  const idx = rows.findIndex((r) => String(r[0]).trim() === String(key).trim());
  if (idx === -1) return { ok: false, message: 'Không tìm thấy mã chỉ số: ' + key };

  const isText = typeof value === 'string' && isNaN(Number(value));
  const targetCol = isText && sheetName === SHEETS.CSKH_FINANCE ? 5 : 4;
  sh.getRange(idx + 2, targetCol).setValue(isText ? escapeSheetText_(value) : value);
  invalidateAiSnapshotCache_();
  return { ok: true, key: key };
}

function jsonResponse_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}

/* ==================== GEMINI AI PROXY & DAILY BRIEFING ==================== */

const DEFAULT_FREE_MODELS = [
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-3-flash-preview',
  'gemini-3.1-flash-lite-preview',
  'gemini-2.0-flash-lite',
];

const VERIFIED_MODELS_CACHE_KEY = 'vifu_verified_models_v16';

function isFreeTierTextModel_(modelId) {
  const id = String(modelId || '').replace(/^models\//, '').toLowerCase();
  if (!id.startsWith('gemini-')) return false;
  if (/(embedding|aqa|imagen|veo|tts|live|native-audio|audio-preview|robotics|computer-use|image-generation|flash-image|image|banana|omni|whisper|bison|gecko|gemma|learnlm|deep-research|gemini-1\.)/.test(id)) {
    return false;
  }
  if (/(-pro-|-pro$|carbon|neon|ultra)/.test(id)) {
    return false;
  }
  return true;
}

function formatModelLabel_(id) {
  const pretty = String(id || '')
    .replace(/^gemini-/i, 'Gemini ')
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
  return pretty;
}

function getCachedVerifiedModels_() {
  const cache = CacheService.getScriptCache();
  try {
    const raw = cache.get(VERIFIED_MODELS_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (err) {
    // ignore cache parse errors
  }
  const probe = handleProbeModels_();
  if (probe && probe.ok && Array.isArray(probe.available) && probe.available.length > 0) {
    try {
      cache.put(VERIFIED_MODELS_CACHE_KEY, JSON.stringify(probe.available), 6 * 60 * 60);
    } catch (err) {
      // ignore
    }
    return probe.available;
  }
  return [];
}

function handleProbeModels_() {
  const apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!apiKey) {
    return {
      ok: true,
      engine: 'none',
      available: [],
      blocked: [],
      message: 'Backend chưa cấu hình GEMINI_API_KEY.',
    };
  }
  try {
    const listRes = UrlFetchApp.fetch(
      'https://generativelanguage.googleapis.com/v1beta/models',
      {
        method: 'get',
        headers: { 'x-goog-api-key': apiKey },
        muteHttpExceptions: true,
      }
    );
    const listCode = listRes.getResponseCode();
    const listJson = JSON.parse(listRes.getContentText() || '{}');
    if (listCode >= 400) {
      return {
        ok: false,
        message: 'Không lấy được danh sách model (' + listCode + '): ' + sanitizeErrorMessage_(listJson.error && listJson.error.message ? listJson.error.message : 'Lỗi'),
      };
    }
    const discovered = (listJson.models || [])
      .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.indexOf('generateContent') !== -1)
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .filter(isFreeTierTextModel_);

    const candidates = [];
    DEFAULT_FREE_MODELS.forEach((id) => {
      if ((!discovered.length || discovered.indexOf(id) !== -1) && candidates.indexOf(id) === -1) {
        candidates.push(id);
      }
    });
    discovered.forEach((id) => {
      if (candidates.length < 8 && /(flash|hydrogen)/i.test(id) && candidates.indexOf(id) === -1) {
        candidates.push(id);
      }
    });
    if (!candidates.length) {
      DEFAULT_FREE_MODELS.forEach((id) => candidates.push(id));
    }

    const available = candidates.map((id) => ({
      id: id,
      label: formatModelLabel_(id),
      shortLabel: id.replace(/^gemini-/i, ''),
      freeTier: true,
    }));
    return { ok: true, available: available, blocked: [] };
  } catch (err) {
    return { ok: false, message: 'Không kiểm tra được model Gemini: ' + sanitizeErrorMessage_(err) };
  }
}

function getAiSnapshot_() {
  const cache = CacheService.getScriptCache();
  try {
    const cached = cache.get(AI_SNAPSHOT_CACHE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (err) {
    // ignore cache parse errors
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const tz = ss.getSpreadsheetTimeZone() || 'Asia/Ho_Chi_Minh';
  const tasks = readTasks_(ss, tz);
  const todayIso = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  const activeTasks = tasks
    .filter((t) => t.status !== 'done')
    .slice(0, 30)
    .map((t) => ({ id: t.id, pillarId: t.pillarId, title: t.title, status: t.status, priority: t.priority, dueDate: t.dueDate }));
  const doneCount = tasks.filter((t) => t.status === 'done').length;

  const metrics = {
    product_lab: { totalApps: 0, releasedApps: 0, apps: [] },
    media_hub: { youtubeViews: 0, facebookViews: 0, tiktokViews: 0, scheduledPosts: 0, demoVideos: 0 },
    sales_orders: { appsSold: 0, revenueMonth: 0, websiteOrders: 0, pendingOrders: 0 },
    license_center: { totalKeysIssued: 0, activeKeys: 0, expiringSoon: 0, activationErrors: 0 },
    cskh_chatbot: { totalInquiries: 0, botResolvedRate: 0, adminTickets: 0, avgReplyMinutes: 0 },
    finance_ops: { monthlyRevenue: 0, monthlyExpense: 0, aiToolsCost: 0, domainStatus: '', backupStatus: '', lastBackupDate: '' },
  };
  const shPm = ss.getSheetByName(SHEETS.PRODUCT_MEDIA);
  if (shPm && shPm.getLastRow() > 1) {
    const pmCols = Math.min(Math.max(shPm.getLastColumn(), 7), 10);
    shPm.getRange(2, 1, shPm.getLastRow() - 1, pmCols).getValues().forEach((r) => {
      const g = String(r[0] || '').trim();
      const k = String(r[1] || '').trim();
      if (g === 'product_lab' && k) {
        const p = Number(r[3]) || 0;
        metrics.product_lab.apps.push({ code: k, progress: p, stage: String(r[6] || '') });
        metrics.product_lab.totalApps++;
        if (p >= 100 || (pmCols >= 10 && parseBoolCell_(r[9]))) metrics.product_lab.releasedApps++;
      } else if (g === 'media_hub' && k in metrics.media_hub) {
        metrics.media_hub[k] = Number(r[3]) || 0;
      }
    });
  }
  const shSl = ss.getSheetByName(SHEETS.SALES_LICENSE);
  if (shSl && shSl.getLastRow() > 1) {
    shSl.getRange(2, 1, shSl.getLastRow() - 1, 5).getValues().forEach((r) => {
      const g = String(r[0] || '').trim();
      const k = String(r[1] || '').trim();
      if (metrics[g] && k in metrics[g]) metrics[g][k] = Number(r[3]) || 0;
    });
  }
  const shCf = ss.getSheetByName(SHEETS.CSKH_FINANCE);
  if (shCf && shCf.getLastRow() > 1) {
    shCf.getRange(2, 1, shCf.getLastRow() - 1, 6).getValues().forEach((r) => {
      const g = String(r[0] || '').trim();
      const k = String(r[1] || '').trim();
      if (!metrics[g] || !(k in metrics[g])) return;
      if (k === 'domainStatus' || k === 'backupStatus' || k === 'lastBackupDate') {
        const val = r[4];
        metrics[g][k] = val instanceof Date ? Utilities.formatDate(val, tz, 'yyyy-MM-dd') : String(val || '');
      } else {
        metrics[g][k] = Number(r[3]) || 0;
      }
    });
  }

  const snap = {
    today: todayIso,
    totalTasks: tasks.length,
    doneTasks: doneCount,
    metrics: metrics,
    activeTasks: activeTasks,
  };
  try {
    cache.put(AI_SNAPSHOT_CACHE_KEY, JSON.stringify(snap), AI_SNAPSHOT_TTL_SECONDS);
  } catch (err) {
    // ignore
  }
  return snap;
}

function handleAssistant_(message, context) {
  const userMsg = String(message || '').trim();
  const attachments = (context && Array.isArray(context.attachments)) ? context.attachments : [];
  if (!userMsg && !attachments.length) return { ok: false, message: 'Nội dung câu hỏi trống.' };

  const props = PropertiesService.getScriptProperties();
  const apiKey = props.getProperty('GEMINI_API_KEY');
  if (!apiKey) {
    return {
      ok: true,
      engine: 'none',
      reply: 'Backend chưa cấu hình GEMINI_API_KEY. Anh chạy hàm setupGeminiApiKey("KEY") trong Apps Script Editor giúp em nhé.',
      suggestedAction: null,
    };
  }

  const isTaskMode = Boolean(context && context.mode === 'task');
  const dataSnapshot = getAiSnapshot_();
  const todayIso = dataSnapshot.today;

  const systemText = isTaskMode
    ? 'Em tên là Linh Nhi — trợ lý AI thực thi tác vụ của VIFUSOFT Operational Hub.\n' +
      'XƯNG HÔ: Xưng "em", gọi người dùng là "anh".\n' +
      'CHẾ ĐỘ THỰC THI TÁC VỤ (LƯU TRỰC TIẾP VÀO Ô GOOGLE SHEET):\n' +
      '- Hoàn thành trọn vẹn, chi tiết toàn văn nội dung công việc được giao (nghiên cứu, dịch thuật, viết bài, kế hoạch...).\n' +
      '- Trình bày bằng văn bản sạch theo đề mục đánh số (1., 2., 3.), CHỮ IN HOA cho tiêu đề lớn và dấu • hoặc - cho gạch đầu dòng.\n' +
      '- KHÔNG kẻ bảng Markdown (|---|---|), KHÔNG dùng ký hiệu ###, **, ~~ và KHÔNG sinh khối ```chart, ```svg, ```file hay ```vifu-action.\n' +
      '- Với dịch thuật hoặc đối chiếu nhiều cột: xuống dòng từng câu/mục rõ ràng để đọc mượt trực tiếp trong Google Sheets.\n' +
      '- Hôm nay là ' + todayIso + '. Dữ liệu tham chiếu (nếu liên quan tới VIFUSOFT):\n' + JSON.stringify(dataSnapshot)
    : 'Em tên là Linh Nhi — trợ lý AI điều hành thông minh của hệ sinh thái VIFUSOFT 3D Operational Hub.\n' +
      'XƯNG HÔ & PHONG CÁCH: Luôn xưng "em" và gọi người dùng là "anh". Trả lời tự nhiên bằng tiếng Việt, ngắn gọn, chuyên nghiệp, gần gũi, rõ ràng.\n\n' +
      'THỨ TỰ ƯU TIÊN TRẢ LỜI (BẮT BUỘC):\n' +
      '1. ƯU TIÊN DỮ LIỆU APP VIFUSOFT TRƯỚC: Mọi câu hỏi liên quan đến công việc, tiến độ, hạn hoàn thành, việc trễ hạn, 6 trụ cột (Sản phẩm, Media Hub, Bán Hàng, Bản Quyền, CSKH & Bot, Tài Chính), doanh thu, đơn hàng, key bản quyền, lượt xem, chatbot, tài chính... em PHẢI đối chiếu dữ liệu thực bên dưới trước (tuyệt đối không tự bịa số liệu).\n' +
      '2. SUY LUẬN TỔNG QUÁT CỦA GEMINI: Nếu câu hỏi không có trong dữ liệu app (kiến thức chung, tư vấn, viết nội dung, dịch thuật, lập trình, phân tích tệp/ảnh đính kèm, vẽ biểu đồ, sơ đồ SVG, tạo tài liệu...), em vận dụng toàn bộ năng lực Gemini để hỗ trợ anh tốt nhất.\n\n' +
      'KHẢ NĂNG ĐỊNH DẠNG & TẠO TÀI NGUYÊN (dùng trực tiếp Markdown, KHÔNG bọc toàn bộ phản hồi trong JSON):\n' +
      '- Định dạng tự nhiên: VIẾT HOA tiêu đề khi cần, **in đậm**, *in nghiêng*, ~~gạch ngang~~, `mã nội tuyến`, danh sách, bảng biểu Markdown, trích dẫn `>`, khối code.\n' +
      '- Vẽ biểu đồ: xuất khối fenced ```chart chứa JSON {"type":"bar|horizontalBar|line|pie|donut","title":"Tiêu đề","labels":["A","B"],"datasets":[{"label":"Nhóm 1","data":[10,20]}]}.\n' +
      '- Vẽ sơ đồ / lưu đồ / mindmap / hình minh họa vector đẹp mắt: xuất khối fenced ```svg với thẻ <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500">...</svg> chi tiết, thẩm mỹ, font Be Vietnam Pro, sans-serif (app tự hiển thị kèm nút tải SVG/PNG @2x).\n' +
      '- Tạo file tài liệu tải về (.doc, .csv, .md, .txt, .html, .json, .pdf, .js, .css, .gs...): xuất khối fenced ```file:ten_file.ext.\n' +
      '- Thao tác trực tiếp trên app (chỉ khi anh yêu cầu rõ ràng tạo việc, hoàn thành việc, mở cụm phòng ban, chuyển 3D/Kanban): thêm ở CUỐI khối fenced ```vifu-action JSON {"type":"createTask|updateTaskStatus|openPillar|switchView","pillarId":"product_lab|media_hub|sales_orders|license_center|cskh_chatbot|finance_ops","title":"","priority":"high|medium|low","dueDate":"","note":"","taskId":"","status":"todo|in_progress|done","view":"3d|kanban"}.\n' +
      '- KHÔNG nhắc tới AI_Jobs hay Antigravity Worker; em là trợ lý trực tiếp phục vụ anh.\n\n' +
      'Hôm nay là ' + todayIso + '. Dữ liệu live từ Google Sheets:\n' + JSON.stringify(dataSnapshot);

  const history = Array.isArray(context && context.history) ? context.history.slice(-10) : [];
  const contents = [];
  history.forEach((h) => {
    const t = String((h && h.text) || '').trim();
    if (!t) return;
    contents.push({
      role: h.role === 'model' ? 'model' : 'user',
      parts: [{ text: t }],
    });
  });

  const textChunks = [];
  const inlineParts = [];
  attachments.forEach((att) => {
    if (!att) return;
    if (att.kind === 'text' && att.data) {
      textChunks.push('[Tệp đính kèm: ' + att.name + ']\n' + att.data + '\n[/Tệp đính kèm]');
    } else if (att.kind === 'inline' && att.data && att.mimeType) {
      inlineParts.push({ inlineData: { mimeType: att.mimeType, data: att.data } });
    }
  });
  if (userMsg) textChunks.push(userMsg);
  else if (inlineParts.length) textChunks.push('Anh gửi tệp/ảnh này, Linh Nhi phân tích giúp anh nhé.');
  const userParts = [{ text: textChunks.join('\n\n') }].concat(inlineParts);
  contents.push({ role: 'user', parts: userParts });

  const rawModel = String((context && context.model) || DEFAULT_FREE_MODELS[0]).trim();
  const preferred = /^gemini-[a-z0-9.\-]+$/i.test(rawModel) ? rawModel : DEFAULT_FREE_MODELS[0];
  const cachedIds = [];
  try {
    const rawCache = CacheService.getScriptCache().get(VERIFIED_MODELS_CACHE_KEY);
    if (rawCache) {
      JSON.parse(rawCache).forEach((m) => {
        if (m && m.id) cachedIds.push(String(m.id));
      });
    }
  } catch (err) {
    // ignore
  }
  const tryOrder = [];
  [preferred].concat(cachedIds).concat(DEFAULT_FREE_MODELS).forEach((id) => {
    if (id && tryOrder.indexOf(id) === -1) tryOrder.push(id);
  });

  const tried = {};
  let lastErr = '';
  const deadline = Date.now() + 25000;

  function runCandidateList_(list) {
    for (let i = 0; i < list.length; i++) {
      if (Date.now() > deadline) {
        lastErr = lastErr || 'Quá thời gian xử lý 25 giây khi thử nhiều model Gemini.';
        break;
      }
      const model = list[i];
      if (tried[model]) continue;
      tried[model] = true;
      const endpoint =
        'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent';
      const payload = {
        systemInstruction: { parts: [{ text: systemText }] },
        contents: contents,
        generationConfig: {
          temperature: 0.55,
          maxOutputTokens: 8192,
        },
      };

      for (let attempt = 0; attempt < 2; attempt++) {
        if (Date.now() > deadline) break;
        try {
          const res = UrlFetchApp.fetch(endpoint, {
            method: 'post',
            contentType: 'application/json',
            headers: { 'x-goog-api-key': apiKey },
            payload: JSON.stringify(payload),
            muteHttpExceptions: true,
          });
          const code = res.getResponseCode();
          const json = JSON.parse(res.getContentText() || '{}');
          if (code >= 200 && code < 300) {
            const parts = (json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts) || [];
            const rawText = parts.map((p) => p.text || '').join('').trim();
            const extracted = extractVifuAction_(rawText);
            return {
              ok: true,
              engine: model,
              fallbackUsed: model !== preferred,
              reply: extracted.cleanText || 'Em chưa nhận được nội dung phản hồi phù hợp từ Gemini.',
              suggestedAction: isTaskMode ? null : (extracted.suggestedAction || null),
            };
          }
          const errMsg = sanitizeErrorMessage_((json.error && json.error.message) || 'Không rõ lỗi');
          lastErr = 'Lỗi Gemini API (' + model + ', HTTP ' + code + '): ' + errMsg;
          if (code === 404) {
            try { CacheService.getScriptCache().remove(VERIFIED_MODELS_CACHE_KEY); } catch (e) {}
          }
          if (code === 503 && attempt === 0 && Date.now() < deadline - 2000) {
            Utilities.sleep(800);
            continue;
          }
          const canFallback =
            code === 503 ||
            code === 500 ||
            code === 502 ||
            code === 504 ||
            code === 429 ||
            code === 404 ||
            code === 403;
          if (!canFallback) {
            return { ok: false, fatal: true, message: lastErr };
          }
          break;
        } catch (err) {
          lastErr = 'Không gọi được Gemini API (' + model + '): ' + sanitizeErrorMessage_(err);
          break;
        }
      }
    }
    return null;
  }

  const firstAttempt = runCandidateList_(tryOrder.slice(0, 6));
  if (firstAttempt) return firstAttempt;

  // Dynamic discovery fallback if every static/cached model hit 503/404/429
  if (Date.now() < deadline - 3000) {
    try {
      const listRes = UrlFetchApp.fetch(
        'https://generativelanguage.googleapis.com/v1beta/models',
        {
          method: 'get',
          headers: { 'x-goog-api-key': apiKey },
          muteHttpExceptions: true,
        }
      );
      if (listRes.getResponseCode() < 400) {
        const listJson = JSON.parse(listRes.getContentText() || '{}');
        const extra = (listJson.models || [])
          .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.indexOf('generateContent') !== -1)
          .map((m) => String(m.name || '').replace(/^models\//, ''))
          .filter((id) => isFreeTierTextModel_(id) && !tried[id])
          .slice(0, 4);
        if (extra.length) {
          const secondAttempt = runCandidateList_(extra);
          if (secondAttempt) return secondAttempt;
        }
      }
    } catch (err) {
      // preserve original error
    }
  }

  return { ok: false, message: sanitizeErrorMessage_(lastErr || 'Các model Gemini Free Tier đang quá tải tạm thời. Anh thử lại sau vài giây nhé.') };
}

function extractVifuAction_(rawText) {
  let suggestedAction = null;
  const cleanText = String(rawText || '')
    .replace(/```vifu-action\s*([\s\S]*?)```/gi, (_, jsonBody) => {
      try {
        const parsed = JSON.parse(String(jsonBody || '').trim());
        if (parsed && typeof parsed === 'object' && parsed.type && parsed.type !== 'createAiJob') {
          suggestedAction = parsed;
        }
      } catch (err) {
        // Ignore malformed action block
      }
      return '';
    })
    .trim();
  return { cleanText: cleanText, suggestedAction: suggestedAction };
}

function setupDailyBriefingTrigger() {
  const existing = ScriptApp.getProjectTriggers();
  existing.forEach((t) => {
    if (t.getHandlerFunction() === 'sendDailyBriefing') {
      ScriptApp.deleteTrigger(t);
    }
  });
  ScriptApp.newTrigger('sendDailyBriefing')
    .timeBased()
    .everyDays(1)
    .atHour(8)
    .inTimezone('Asia/Ho_Chi_Minh')
    .create();
  Logger.log('Đã tạo lịch gửi Báo cáo đầu ngày lúc 08:00 (Asia/Ho_Chi_Minh).');
}

function sendDailyBriefing() {
  const data = buildDashboardPayload_();
  const tasks = data.tasks || [];
  const todayIso = Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd');
  const nowIso = Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', "yyyy-MM-dd'T'HH:mm");
  const todayDisplay = Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'dd/MM/yyyy');
  const done = tasks.filter((t) => t.status === 'done').length;
  const overdue = tasks.filter((t) => {
    if (t.status === 'done' || !t.dueDate) return false;
    return t.dueDate.length >= 16 ? t.dueDate < nowIso : t.dueDate < todayIso;
  });
  const s = (data.metrics && data.metrics.sales_orders) || {};
  const l = (data.metrics && data.metrics.license_center) || {};
  const c = (data.metrics && data.metrics.cskh_chatbot) || {};

  const lines = [
    'BÁO CÁO ĐẦU NGÀY VIFUSOFT — ' + todayDisplay,
    '• Tiến độ công việc: ' + done + '/' + tasks.length + ' hoàn thành',
    '• Tác vụ trễ hạn: ' + overdue.length,
    '• Doanh thu tháng: ' + Number(s.revenueMonth || 0).toLocaleString('vi-VN') + ' đ',
    '• Đơn chờ xác nhận: ' + (s.pendingOrders || 0) + ' | Ticket CSKH: ' + (c.adminTickets || 0),
    '• Key sắp hết hạn: ' + (l.expiringSoon || 0) + ' | Lỗi kích hoạt: ' + (l.activationErrors || 0),
  ];
  if (overdue.length) {
    lines.push('', 'Ưu tiên xử lý ngay:');
    overdue.slice(0, 5).forEach((t, i) => {
      lines.push((i + 1) + '. [' + t.id + '] ' + t.title + ' (Hạn: ' + t.dueDate + ')');
    });
  }
  const message = lines.join('\n');

  const props = PropertiesService.getScriptProperties();
  const botToken = props.getProperty('TELEGRAM_BOT_TOKEN');
  const chatId = props.getProperty('TELEGRAM_CHAT_ID');

  if (botToken && chatId) {
    try {
      UrlFetchApp.fetch('https://api.telegram.org/bot' + botToken + '/sendMessage', {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify({ chat_id: chatId, text: message }),
        muteHttpExceptions: true,
      });
    } catch (err) {
      Logger.log('Lỗi gửi Telegram: ' + sanitizeErrorMessage_(err));
    }
  }

  try {
    const ownerEmail = Session.getEffectiveUser().getEmail();
    if (ownerEmail && MailApp.getRemainingDailyQuota() > 0) {
      MailApp.sendEmail({
        to: ownerEmail,
        subject: '[VIFUSOFT Hub] Báo cáo đầu ngày ' + todayDisplay,
        body: message,
      });
    }
  } catch (err) {
    Logger.log('Lỗi gửi Email báo cáo: ' + sanitizeErrorMessage_(err));
  }
  return message;
}
