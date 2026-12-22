/**
 * VIFUSOFT Operational Hub — Execution Plane Local Worker Example (Node.js 18+)
 *
 * Connects your local machine / Antigravity runner to the Hub's `AI_Jobs` queue
 * WITHOUT exposing passwords or API URLs in the public repository.
 *
 * USAGE (PowerShell):
 *   $env:VIFU_API_URL = "https://script.google.com/macros/s/.../exec"
 *   $env:VIFU_ADMIN_PASSWORD = "your_admin_password"
 *   node backend/local_worker_example.mjs
 */

const API_URL = (process.env.VIFU_API_URL || '').trim();
const ADMIN_PASSWORD = process.env.VIFU_ADMIN_PASSWORD || '';
const POLL_MS = Number(process.env.VIFU_POLL_MS || 20000);

if (!API_URL || !ADMIN_PASSWORD) {
  console.error('Thiếu biến môi trường VIFU_API_URL hoặc VIFU_ADMIN_PASSWORD.');
  process.exit(1);
}

async function postGas(payload) {
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
    redirect: 'follow',
  });
  return res.json();
}

async function login() {
  const data = await postGas({ action: 'login', password: ADMIN_PASSWORD });
  if (!data.ok || !data.token) {
    throw new Error(data.message || 'Đăng nhập Worker thất bại.');
  }
  return data.token;
}

async function runJob(job) {
  console.log(`[Worker] Bắt đầu xử lý ${job.id} (${job.jobType}) — ${job.targetApp}: ${job.title}`);
  // Replace this hook with your local Antigravity / Playwright / ffmpeg / PDF build script
  await new Promise((r) => setTimeout(r, 1500));
  return `https://drive.google.com/#replace-with-output-for-${encodeURIComponent(job.id)}`;
}

async function loop() {
  let token = await login();
  console.log('[Worker] Đã đăng nhập và bắt đầu theo dõi hàng đợi AI_Jobs...');

  while (true) {
    try {
      const sep = API_URL.includes('?') ? '&' : '?';
      const res = await fetch(`${API_URL}${sep}action=getPendingJobs&token=${encodeURIComponent(token)}`);
      const data = await res.json();
      if (data.code === 'UNAUTHORIZED') {
        token = await login();
        continue;
      }
      const jobs = Array.isArray(data.jobs) ? data.jobs : [];
      for (const job of jobs) {
        await postGas({ action: 'updateAiJob', token, jobId: job.id, patch: { status: 'running' } });
        try {
          const resultUrl = await runJob(job);
          await postGas({ action: 'updateAiJob', token, jobId: job.id, patch: { status: 'done', resultUrl } });
          console.log(`[Worker] Hoàn tất ${job.id}: ${resultUrl}`);
        } catch (err) {
          await postGas({ action: 'updateAiJob', token, jobId: job.id, patch: { status: 'failed' } });
          console.error(`[Worker] Lỗi khi xử lý ${job.id}:`, err.message);
        }
      }
    } catch (err) {
      console.error('[Worker] Lỗi vòng lặp poll:', err.message);
    }
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
}

loop().catch((err) => {
  console.error('[Worker] Dừng:', err.message);
  process.exit(1);
});
