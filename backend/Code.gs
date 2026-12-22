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

const SHEETS = {
  OVERVIEW: 'Tổng quan',
  TASKS: 'Công việc',
  PRODUCT_MEDIA: 'Sản phẩm & Truyền thông',
  SALES_LICENSE: 'Đơn hàng & Bản quyền',
  CSKH_FINANCE: 'CSKH & Tài chính',
  AI_JOBS: 'AI_Jobs',
};

const PILLAR_IDS = [
  { id: 'product_lab', label: 'Xưởng Sản Phẩm' },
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
      ? 'OK: Đã cấu hình GEMINI_API_KEY (Trợ lý Elon Musk Live).'
      : 'THIẾU: Chạy setupGeminiApiKey("AIza...") để kích hoạt Gemini 2.5 Flash.',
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
    { assistantName: 'Elon Musk', history: [] }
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
  });
  Logger.log('Đã lưu ADMIN_PASSWORD_SALT và ADMIN_PASSWORD_HASH thành công.');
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
        `=COUNTIF('${SHEETS.TASKS}'!$B$2:$B$1000; A${r})`,
        `=COUNTIFS('${SHEETS.TASKS}'!$B$2:$B$1000; A${r}; '${SHEETS.TASKS}'!$D$2:$D$1000; "done")`,
        `=COUNTIFS('${SHEETS.TASKS}'!$B$2:$B$1000; A${r}; '${SHEETS.TASKS}'!$D$2:$D$1000; "in_progress")`,
        `=COUNTIFS('${SHEETS.TASKS}'!$B$2:$B$1000; A${r}; '${SHEETS.TASKS}'!$D$2:$D$1000; "todo")`,
        `=COUNTIFS('${SHEETS.TASKS}'!$B$2:$B$1000; A${r}; '${SHEETS.TASKS}'!$D$2:$D$1000; "<>done"; '${SHEETS.TASKS}'!$F$2:$F$1000; "<"&TODAY(); '${SHEETS.TASKS}'!$F$2:$F$1000; "<>")`,
        `=IFERROR(D${r}/C${r}; 0)`,
      ];
    })
  );
  shOverview.getRange(2, 8, PILLAR_IDS.length, 1).setNumberFormat('0%');

  // 2. Sheet Công việc
  ensureSheet_(ss, SHEETS.TASKS, [
    'Mã tác vụ',
    'Mã trụ cột',
    'Tiêu đề tác vụ',
    'Trạng thái',
    'Mức ưu tiên',
    'Hạn hoàn thành',
    'Ghi chú',
    'Cập nhật lúc',
  ]);

  // 3. Sheet Sản phẩm & Truyền thông
  const shPm = ensureSheet_(ss, SHEETS.PRODUCT_MEDIA, [
    'Nhóm',
    'Mã chỉ số',
    'Tên hiển thị',
    'Giá trị số',
    'PDF sẵn sàng',
    'KB sẵn sàng',
    'Ghi chú / Giai đoạn',
  ]);
  if (shPm.getLastRow() === 1) {
    shPm.getRange(2, 1, 5, 7).setValues([
      ['media_hub', 'youtubeViews', 'Lượt xem YouTube', 0, '', '', 'Tổng views kênh YouTube'],
      ['media_hub', 'facebookViews', 'Lượt xem Facebook', 0, '', '', 'Tổng views Fanpage / Reels'],
      ['media_hub', 'tiktokViews', 'Lượt xem TikTok', 0, '', '', 'Tổng views TikTok'],
      ['media_hub', 'scheduledPosts', 'Bài viết lên lịch', 0, '', '', 'Số bài sắp đăng'],
      ['media_hub', 'demoVideos', 'Video demo sản phẩm', 0, '', '', 'Tổng số video demo'],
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
        serverTime: new Date().toISOString(),
        passwordConfigured: Boolean(PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD_HASH')),
      });
    }

    if (action === 'getDashboard') {
      if (!verifySessionToken_(params.token)) {
        return jsonResponse_({
          ok: false,
          code: 'UNAUTHORIZED',
          message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.',
        });
      }
      return jsonResponse_(buildDashboardPayload_());
    }

    if (action === 'getPendingJobs') {
      if (!verifySessionToken_(params.token)) {
        return jsonResponse_({
          ok: false,
          code: 'UNAUTHORIZED',
          message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.',
        });
      }
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      const pending = readAiJobs_(ss).filter((j) => j.status === 'pending');
      return jsonResponse_({ ok: true, jobs: pending });
    }

    return jsonResponse_({ ok: false, message: 'Hành động không được hỗ trợ.' });
  } catch (err) {
    return jsonResponse_({ ok: false, message: err.message || String(err) });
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

    if (action === 'assistant') {
      return jsonResponse_(handleAssistant_(body.message, body.context || {}));
    }

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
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
      if (action === 'createAiJob') {
        return jsonResponse_(createAiJob_(body.job || {}));
      }
      if (action === 'updateAiJob') {
        return jsonResponse_(updateAiJob_(body.jobId, body.patch || {}));
      }
      if (action === 'changePassword') {
        return jsonResponse_(handleChangePassword_(body.currentPassword, body.newPassword));
      }
      return jsonResponse_({ ok: false, message: 'Hành động không hợp lệ.' });
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return jsonResponse_({ ok: false, message: err.message || String(err) });
  }
}

/* ==================== AUTH & SESSION ==================== */

function handleLogin_(password) {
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
  const expiresAt = Date.now() + SESSION_TTL_SECONDS * 1000;
  cache.put('vifu_sess_' + token, String(expiresAt), SESSION_TTL_SECONDS);

  return jsonResponse_({
    ok: true,
    token: token,
    expiresAt: expiresAt,
  });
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
  props.setProperties({
    ADMIN_PASSWORD_SALT: newSalt,
    ADMIN_PASSWORD_HASH: newHash,
  });
  return {
    ok: true,
    message: 'Đã đổi mật khẩu đăng nhập thành công.',
  };
}

function verifySessionToken_(token) {
  if (!token || String(token).length < 24) return false;
  const cache = CacheService.getScriptCache();
  const val = cache.get('vifu_sess_' + String(token));
  if (!val) return false;
  const exp = Number(val);
  return Number.isFinite(exp) && Date.now() < exp;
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

  // Sheet Sản phẩm & Truyền thông
  const shPm = ss.getSheetByName(SHEETS.PRODUCT_MEDIA);
  if (shPm && shPm.getLastRow() > 1) {
    const rows = shPm.getRange(2, 1, shPm.getLastRow() - 1, 7).getValues();
    rows.forEach((r) => {
      const group = String(r[0] || '').trim();
      const key = String(r[1] || '').trim();
      if (group === 'product_lab' && key) {
        const progress = Number(r[3]) || 0;
        metrics.product_lab.apps.push({
          code: key,
          progress: progress,
          pdfReady: Boolean(r[4] === true || String(r[4]).toLowerCase() === 'true' || String(r[4]).toLowerCase() === 'yes' || String(r[4]) === '1'),
          kbReady: Boolean(r[5] === true || String(r[5]).toLowerCase() === 'true' || String(r[5]).toLowerCase() === 'yes' || String(r[5]) === '1'),
          stage: String(r[6] || ''),
        });
        metrics.product_lab.totalApps++;
        if (progress >= 100) metrics.product_lab.releasedApps++;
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

  return {
    ok: true,
    updatedAt: new Date().toISOString(),
    geminiConfigured: Boolean(PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY')),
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
  const title = String(input.title || '').trim();
  if (!title) return { ok: false, message: 'Thiếu nội dung yêu cầu AI Job.' };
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
  const id = 'JOB-' + Math.floor(1000 + Math.random() * 8999);
  const nowIso = new Date().toISOString();
  const job = {
    id: id,
    jobType: String(input.jobType || 'custom_ai'),
    targetApp: String(input.targetApp || 'VIFUSOFT'),
    title: title,
    status: 'pending',
    resultUrl: '',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  sh.appendRow([job.id, job.jobType, job.targetApp, job.title, job.status, job.resultUrl, job.createdAt, job.updatedAt]);
  return { ok: true, id: job.id, job: job };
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
  sh.getRange(rowIdx, 1, 1, 8).setValues([
    [
      current[0],
      patch.jobType !== undefined ? String(patch.jobType) : current[1],
      patch.targetApp !== undefined ? String(patch.targetApp) : current[2],
      patch.title !== undefined ? String(patch.title).trim() : current[3],
      patch.status !== undefined ? String(patch.status) : current[4],
      patch.resultUrl !== undefined ? String(patch.resultUrl).trim() : current[5],
      current[6],
      nowIso,
    ],
  ]);
  return { ok: true, id: jobId };
}

function readTasks_(ss, tz) {
  const sh = ss.getSheetByName(SHEETS.TASKS);
  if (!sh || sh.getLastRow() <= 1) return [];
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 8).getValues();
  return rows
    .filter((r) => r[0] || r[2])
    .map((r) => {
      let dueStr = '';
      if (r[5] instanceof Date) {
        const hh = r[5].getHours();
        const mm = r[5].getMinutes();
        dueStr =
          hh !== 0 || mm !== 0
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
        status: String(r[3] || 'todo'),
        priority: String(r[4] || 'medium'),
        dueDate: dueStr,
        note: noteStr,
        aiAssignee: aiAssignee,
      };
    });
}

function createTask_(input) {
  const title = String(input.title || '').trim();
  const pillarId = String(input.pillarId || '').trim();
  if (!title) return { ok: false, message: 'Thiếu tiêu đề công việc.' };
  if (!PILLAR_IDS.some((p) => p.id === pillarId)) return { ok: false, message: 'Mã trụ cột không hợp lệ.' };

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(SHEETS.TASKS);
  if (!sh) return { ok: false, message: 'Chưa có sheet Công việc. Hãy chạy setupSpreadsheet().' };

  const id = 'TK-' + Math.floor(1000 + Math.random() * 8999);
  const nowIso = new Date().toISOString();
  let note = String(input.note || '').trim();
  const aiAssignee = String(input.aiAssignee || 'none').trim();
  if (aiAssignee === 'antigravity' && note.indexOf('[AI: Antigravity]') === -1) {
    note = ('[AI: Antigravity] ' + note).trim();
  } else if (aiAssignee === 'gemini' && note.indexOf('[AI: Gemini]') === -1) {
    note = ('[AI: Gemini] ' + note).trim();
  }
  sh.appendRow([
    id,
    pillarId,
    title,
    String(input.status || 'todo'),
    String(input.priority || 'medium'),
    String(input.dueDate || ''),
    note,
    nowIso,
  ]);
  return { ok: true, id: id };
}

function updateTask_(taskId, patch) {
  if (!taskId) return { ok: false, message: 'Thiếu mã tác vụ.' };
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(SHEETS.TASKS);
  if (!sh || sh.getLastRow() <= 1) return { ok: false, message: 'Không tìm thấy tác vụ.' };

  const ids = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
  const rowOffset = ids.findIndex((r) => String(r[0]) === String(taskId));
  if (rowOffset === -1) return { ok: false, message: 'Không tìm thấy mã tác vụ: ' + taskId };

  const rowIdx = rowOffset + 2;
  const current = sh.getRange(rowIdx, 1, 1, 8).getValues()[0];
  sh.getRange(rowIdx, 1, 1, 8).setValues([
    [
      current[0],
      patch.pillarId !== undefined ? String(patch.pillarId) : current[1],
      patch.title !== undefined ? String(patch.title).trim() : current[2],
      patch.status !== undefined ? String(patch.status) : current[3],
      patch.priority !== undefined ? String(patch.priority) : current[4],
      patch.dueDate !== undefined ? String(patch.dueDate) : current[5],
      patch.note !== undefined ? String(patch.note).trim() : current[6],
      new Date().toISOString(),
    ],
  ]);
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
  return { ok: true, id: taskId };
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
  sh.getRange(idx + 2, targetCol).setValue(value);
  return { ok: true, key: key };
}

function jsonResponse_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}

/* ==================== GEMINI AI PROXY & DAILY BRIEFING ==================== */

function handleAssistant_(message, context) {
  const userMsg = String(message || '').trim();
  if (!userMsg) return { ok: false, message: 'Nội dung câu hỏi trống.' };

  const props = PropertiesService.getScriptProperties();
  const apiKey = props.getProperty('GEMINI_API_KEY');
  if (!apiKey) {
    return {
      ok: true,
      engine: 'none',
      reply: 'Backend chưa cấu hình GEMINI_API_KEY. Hãy chạy hàm setupGeminiApiKey("KEY") trong Apps Script Editor rồi thử lại.',
      suggestedAction: null,
    };
  }

  const assistantName = String((context && context.assistantName) || 'Elon Musk').trim() || 'Elon Musk';
  const liveData = buildDashboardPayload_();
  const todayIso = Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd');
  const activeTasks = (liveData.tasks || [])
    .filter((t) => t.status !== 'done')
    .slice(0, 25)
    .map((t) => ({ id: t.id, pillarId: t.pillarId, title: t.title, status: t.status, priority: t.priority, dueDate: t.dueDate }));
  const recentJobs = (liveData.aiJobs || [])
    .slice(0, 15)
    .map((j) => ({ id: j.id, jobType: j.jobType, targetApp: j.targetApp, title: j.title, status: j.status }));

  const dataSnapshot = {
    today: todayIso,
    metrics: liveData.metrics,
    activeTasks: activeTasks,
    aiJobs: recentJobs,
  };

  const systemText =
    'Bạn là "' + assistantName + '", trợ lý điều hành thông minh của hệ sinh thái VIFUSOFT (trả lời tự nhiên bằng tiếng Việt, ngắn gọn, súc tích, thân thiện).\n' +
    'Bạn có thể trả lời MỌI câu hỏi: cả vận hành nội bộ VIFUSOFT, chiến lược kinh doanh, viết nội dung/kịch bản video, lẫn kiến thức chung.\n' +
    'Quy tắc số liệu: Khi nói về số liệu nội bộ VIFUSOFT, CHỈ dùng dữ liệu thực bên dưới (không tự bịa). Hôm nay là ' + todayIso + '.\n' +
    'Dữ liệu live từ 6 Google Sheets:\n' + JSON.stringify(dataSnapshot) + '\n\n' +
    'BẮT BUỘC trả về đúng JSON hợp lệ theo schema:\n' +
    '{\n' +
    '  "reply": "Câu trả lời tiếng Việt rõ ràng",\n' +
    '  "suggestedAction": null HOẶC {\n' +
    '    "type": "createTask" | "updateTaskStatus" | "createAiJob" | "openPillar" | "switchView",\n' +
    '    "pillarId": "product_lab|media_hub|sales_orders|license_center|cskh_chatbot|finance_ops",\n' +
    '    "title": "tiêu đề ngắn nếu tạo việc hoặc AI job",\n' +
    '    "priority": "high|medium|low",\n' +
    '    "dueDate": "yyyy-MM-dd hoặc chuỗi rỗng",\n' +
    '    "note": "",\n' +
    '    "taskId": "TK-... nếu cập nhật trạng thái",\n' +
    '    "status": "todo|in_progress|done",\n' +
    '    "jobType": "video_guide|export_pdf|capture_screens|build_kb|custom_ai",\n' +
    '    "targetApp": "TON_KHO_V2|BAO_TRI_TB|SO_THU_CHI|SAN_XUAT_GON|TON_KHO|VIFUSOFT",\n' +
    '    "view": "3d|kanban"\n' +
    '  }\n' +
    '}\n' +
    'Chỉ đặt suggestedAction khác null khi người dùng yêu cầu rõ một thao tác (tạo việc, hoàn thành việc, tạo video/PDF/chụp @2x/KB qua AI_Jobs, mở phòng ban, chuyển view).';

  const history = Array.isArray(context && context.history) ? context.history.slice(-8) : [];
  const contents = [];
  history.forEach((h) => {
    const t = String((h && h.text) || '').trim();
    if (!t) return;
    contents.push({
      role: h.role === 'model' ? 'model' : 'user',
      parts: [{ text: t }],
    });
  });
  contents.push({ role: 'user', parts: [{ text: userMsg }] });

  const rawModel = String((context && context.model) || 'gemini-2.5-flash').trim();
  const model = /^gemini-[a-z0-9.\-]+$/i.test(rawModel) ? rawModel : 'gemini-2.5-flash';
  const endpoint =
    'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' +
    encodeURIComponent(apiKey);

  const payload = {
    systemInstruction: { parts: [{ text: systemText }] },
    contents: contents,
    generationConfig: {
      temperature: 0.4,
      maxOutputTokens: 1024,
      responseMimeType: 'application/json',
    },
  };

  try {
    const res = UrlFetchApp.fetch(endpoint, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload),
      muteHttpExceptions: true,
    });
    const code = res.getResponseCode();
    const json = JSON.parse(res.getContentText() || '{}');
    if (code >= 400) {
      return { ok: false, message: 'Lỗi Gemini API (' + code + '): ' + (json.error && json.error.message ? json.error.message : 'Không rõ lỗi') };
    }
    const parts = (json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts) || [];
    const rawText = parts.map((p) => p.text || '').join('').trim();
    const parsed = parseGeminiJson_(rawText);
    return {
      ok: true,
      engine: model,
      reply: parsed.reply || 'Gemini không trả về phản hồi.',
      suggestedAction: parsed.suggestedAction || null,
    };
  } catch (err) {
    return { ok: false, message: 'Không gọi được Gemini API: ' + (err.message || String(err)) };
  }
}

function parseGeminiJson_(rawText) {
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
  } catch (err) {
    // Fallback to raw plain text
  }
  return { reply: cleaned, suggestedAction: null };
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
  const todayDisplay = Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'dd/MM/yyyy');
  const done = tasks.filter((t) => t.status === 'done').length;
  const overdue = tasks.filter((t) => t.status !== 'done' && t.dueDate && t.dueDate < todayIso);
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
    UrlFetchApp.fetch('https://api.telegram.org/bot' + botToken + '/sendMessage', {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({ chat_id: chatId, text: message }),
      muteHttpExceptions: true,
    });
  }

  const ownerEmail = Session.getEffectiveUser().getEmail();
  if (ownerEmail) {
    MailApp.sendEmail({
      to: ownerEmail,
      subject: '[VIFUSOFT Hub] Báo cáo đầu ngày ' + todayDisplay,
      body: message,
    });
  }
  return message;
}
