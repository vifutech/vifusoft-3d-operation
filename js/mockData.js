/**
 * VIFUSOFT 3D Operational Hub — Demo Mock Data ONLY
 * Contains zero real credentials, zero real API URLs, and zero private customer data.
 */

function offsetDate(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createMockDashboard() {
  return {
    mode: 'demo',
    updatedAt: new Date().toISOString(),
    metrics: {
      product_lab: {
        totalApps: 12,
        releasedApps: 8,
        apps: [
          { code: 'TON_KHO_V2', progress: 60, qaReady: true, pdfReady: true, kbReady: true, demoVideoReady: false, storeLive: false, stage: 'Sẵn sàng phát hành' },
          { code: 'BAO_TRI_TB', progress: 100, qaReady: true, pdfReady: true, kbReady: true, demoVideoReady: true, storeLive: true, stage: 'Đang bán' },
          { code: 'SO_THU_CHI', progress: 100, qaReady: true, pdfReady: true, kbReady: true, demoVideoReady: true, storeLive: true, stage: 'Đang bán' },
          { code: 'SAN_XUAT_GON', progress: 20, qaReady: false, pdfReady: false, kbReady: true, demoVideoReady: false, storeLive: false, stage: 'Đang QA' },
          { code: 'TON_KHO', progress: 100, qaReady: true, pdfReady: true, kbReady: true, demoVideoReady: true, storeLive: true, stage: 'Ổn định' },
        ],
      },
      media_hub: {
        youtubeViews: 48620,
        facebookViews: 32450,
        tiktokViews: 94180,
        scheduledPosts: 7,
        demoVideos: 14,
        trend7d: [18200, 21400, 24900, 22100, 28600, 31500, 36800],
      },
      sales_orders: {
        appsSold: 42,
        revenueMonth: 58900000,
        monthlyRevenueTarget: 80000000,
        websiteOrders: 18,
        pendingOrders: 3,
        trend7d: [6.2, 8.4, 7.1, 10.5, 9.8, 12.1, 14.8],
      },
      license_center: {
        totalKeysIssued: 126,
        activeKeys: 112,
        expiringSoon: 8,
        activationErrors: 2,
      },
      cskh_chatbot: {
        totalInquiries: 384,
        botResolvedRate: 86.5,
        adminTickets: 4,
        avgReplyMinutes: 12,
        trend7d: [78, 81, 83, 82, 85, 86, 86.5],
      },
      finance_ops: {
        monthlyRevenue: 58900000,
        monthlyExpense: 9450000,
        aiToolsCost: 2650000,
        domainStatus: 'Hoạt động (còn 214 ngày)',
        backupStatus: 'Đồng bộ GitHub ổn định',
        lastBackupDate: offsetDate(-1),
        trend6m: [32, 38, 41, 46, 51, 58.9],
      },
    },
    tasks: [
      // Product Lab (3/5 done, 1 overdue)
      {
        id: 'TK-101',
        pillarId: 'product_lab',
        title: 'Xuất bản PDF hướng dẫn TON_KHO_V2 V1.00',
        status: 'in_progress',
        priority: 'high',
        dueDate: offsetDate(-2),
        note: 'Chèn ảnh chụp @2x các màn hình nhập xuất kho và kiểm tra lại chính sách bản quyền.',
      },
      {
        id: 'TK-102',
        pillarId: 'product_lab',
        title: 'Chốt QA giao diện mobile SAN_XUAT_GON',
        status: 'todo',
        priority: 'medium',
        dueDate: offsetDate(3),
        note: 'Rà lại bảng định mức trên màn hình 390px và nút thao tác.',
      },
      {
        id: 'TK-103',
        pillarId: 'product_lab',
        title: 'Cập nhật chatbot_kb.md cho BAO_TRI_TB',
        status: 'done',
        priority: 'medium',
        dueDate: offsetDate(-5),
        note: 'Đã bổ sung 18 cặp Q&A và đẩy lên Knowledge Base.',
      },
      {
        id: 'TK-104',
        pillarId: 'product_lab',
        title: 'Tối ưu tốc độ đồng bộ SO_THU_CHI',
        status: 'done',
        priority: 'low',
        dueDate: offsetDate(-7),
        note: 'Giảm 35% thời gian tải bảng sổ quỹ nhờ đọc batch 1 lần.',
      },
      {
        id: 'TK-105',
        pillarId: 'product_lab',
        title: 'Chuẩn hóa tab Hướng dẫn 4 bước TON_KHO',
        status: 'done',
        priority: 'low',
        dueDate: offsetDate(-10),
        note: 'Đã kiểm tra dung lượng CellImage dưới 30.000 ký tự.',
      },

      // Media Hub (2/4 done, 0 overdue)
      {
        id: 'TK-201',
        pillarId: 'media_hub',
        title: 'Quay video ngắn TikTok demo quét tồn kho',
        status: 'in_progress',
        priority: 'high',
        dueDate: offsetDate(1),
        note: 'Kịch bản 45 giây quay trực tiếp trên điện thoại và máy tính.',
      },
      {
        id: 'TK-202',
        pillarId: 'media_hub',
        title: 'Lên lịch 3 bài hướng dẫn Facebook tuần này',
        status: 'todo',
        priority: 'medium',
        dueDate: offsetDate(4),
        note: 'Tập trung vào bài toán quản lý bảo trì máy móc và công nợ.',
      },
      {
        id: 'TK-203',
        pillarId: 'media_hub',
        title: 'Đăng video YouTube cài đặt BAO_TRI_TB từ A-Z',
        status: 'done',
        priority: 'high',
        dueDate: offsetDate(-4),
        note: 'Video dài 6 phút, đã ghim link vifusoft.com dưới mô tả.',
      },
      {
        id: 'TK-204',
        pillarId: 'media_hub',
        title: 'Cập nhật thumbnail bộ video SO_THU_CHI',
        status: 'done',
        priority: 'low',
        dueDate: offsetDate(-6),
        note: 'Đồng bộ màu xanh dương – ngọc VIFUSOFT.',
      },

      // Sales & Orders (2/4 done, 1 overdue)
      {
        id: 'TK-301',
        pillarId: 'sales_orders',
        title: 'Xác nhận 3 đơn đặt hàng mới từ vifusoft.com',
        status: 'todo',
        priority: 'high',
        dueDate: offsetDate(-1),
        note: 'Đối chiếu chuyển khoản và gửi link hướng dẫn kèm key kích hoạt.',
      },
      {
        id: 'TK-302',
        pillarId: 'sales_orders',
        title: 'Cập nhật bảng giá combo 2 app trên website',
        status: 'in_progress',
        priority: 'medium',
        dueDate: offsetDate(2),
        note: 'Đề xuất combo TON_KHO_V2 + SO_THU_CHI cho xưởng nhỏ.',
      },
      {
        id: 'TK-303',
        pillarId: 'sales_orders',
        title: 'Tổng kết doanh thu tuần trước',
        status: 'done',
        priority: 'medium',
        dueDate: offsetDate(-3),
        note: 'Ghi nhận tăng 18% lượt đặt mua tự nhiên từ YouTube.',
      },
      {
        id: 'TK-304',
        pillarId: 'sales_orders',
        title: 'Gửi email cảm ơn khách hàng doanh nghiệp mới',
        status: 'done',
        priority: 'low',
        dueDate: offsetDate(-5),
        note: 'Kèm hướng dẫn sao lưu định kỳ và kênh hỗ trợ nhanh.',
      },

      // License Center (2/3 done, 1 overdue)
      {
        id: 'TK-401',
        pillarId: 'license_center',
        title: 'Xử lý 2 yêu cầu lỗi kích hoạt đổi file Sheet',
        status: 'in_progress',
        priority: 'high',
        dueDate: offsetDate(-1),
        note: 'Kiểm tra Spreadsheet ID cũ và cấp phép chuyển đổi hợp lệ.',
      },
      {
        id: 'TK-402',
        pillarId: 'license_center',
        title: 'Gửi nhắc gia hạn cho 8 key sắp hết hạn',
        status: 'done',
        priority: 'medium',
        dueDate: offsetDate(-2),
        note: 'Đã đánh dấu nhóm sắp hết hạn trong vòng 15 ngày.',
      },
      {
        id: 'TK-403',
        pillarId: 'license_center',
        title: 'Đối soát danh sách key vĩnh viễn tháng này',
        status: 'done',
        priority: 'low',
        dueDate: offsetDate(-8),
        note: 'Toàn bộ mã key khớp đúng định dạng và không trùng lặp.',
      },

      // CSKH & Chatbot (1/3 done, 1 overdue)
      {
        id: 'TK-501',
        pillarId: 'cskh_chatbot',
        title: 'Hỗ trợ 4 ticket kỹ thuật đang chờ admin',
        status: 'todo',
        priority: 'high',
        dueDate: offsetDate(-1),
        note: 'Chủ yếu hỏi về cấp quyền Google lần đầu và chia sẻ nhân viên.',
      },
      {
        id: 'TK-502',
        pillarId: 'cskh_chatbot',
        title: 'Bổ sung câu hỏi lỗi CORS / Web App vào bot',
        status: 'in_progress',
        priority: 'medium',
        dueDate: offsetDate(2),
        note: 'Giúp tăng tỷ lệ bot tự giải quyết vượt mốc 90%.',
      },
      {
        id: 'TK-503',
        pillarId: 'cskh_chatbot',
        title: 'Rà soát log câu hỏi chatbot tuần qua',
        status: 'done',
        priority: 'low',
        dueDate: offsetDate(-4),
        note: 'Tỷ lệ hài lòng trung bình đạt 4.8/5 sao.',
      },

      // Finance & Ops (2/3 done, 0 overdue)
      {
        id: 'TK-601',
        pillarId: 'finance_ops',
        title: 'Chốt sổ thu chi công cụ AI & hosting tháng',
        status: 'in_progress',
        priority: 'medium',
        dueDate: offsetDate(5),
        note: 'Đối chiếu sao kê thẻ và phân loại chi phí cố định / biến đổi.',
      },
      {
        id: 'TK-602',
        pillarId: 'finance_ops',
        title: 'Sao lưu toàn bộ mã nguồn lên kho lưu trữ phụ',
        status: 'done',
        priority: 'high',
        dueDate: offsetDate(-1),
        note: 'Đã kiểm tra git status sạch và loại trừ file .clasp.json.',
      },
      {
        id: 'TK-603',
        pillarId: 'finance_ops',
        title: 'Kiểm tra trạng thái SSL và DNS vifusoft.com',
        status: 'done',
        priority: 'low',
        dueDate: offsetDate(-9),
        note: 'Tên miền hoạt động ổn định, chứng chỉ tự động gia hạn.',
      },
    ],
    aiJobs: [
      {
        id: 'JOB-101',
        jobType: 'video_guide',
        targetApp: 'BAO_TRI_TB',
        title: 'Dựng video hướng dẫn cài đặt BAO_TRI_TB (60s)',
        status: 'done',
        resultUrl: 'https://vifusoft.com/#demo-video-bao-tri',
        createdAt: new Date(Date.now() - 1000 * 60 * 180).toISOString(),
        updatedAt: new Date(Date.now() - 1000 * 60 * 45).toISOString(),
      },
      {
        id: 'JOB-102',
        jobType: 'capture_screens',
        targetApp: 'TON_KHO_V2',
        title: 'Chụp bộ ảnh màn hình @2x cho tài liệu PDF TON_KHO_V2',
        status: 'running',
        resultUrl: '',
        createdAt: new Date(Date.now() - 1000 * 60 * 35).toISOString(),
        updatedAt: new Date(Date.now() - 1000 * 60 * 8).toISOString(),
      },
      {
        id: 'JOB-103',
        jobType: 'export_pdf',
        targetApp: 'SAN_XUAT_GON',
        title: 'Biên dịch PDF hướng dẫn sử dụng SAN_XUAT_GON V1.00',
        status: 'pending',
        resultUrl: '',
        createdAt: new Date(Date.now() - 1000 * 60 * 12).toISOString(),
        updatedAt: new Date(Date.now() - 1000 * 60 * 12).toISOString(),
      },
    ],
  };
}
