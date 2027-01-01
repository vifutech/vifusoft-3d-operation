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

let stopping = false;
process.on('SIGINT', () => {
  console.log('\n[Worker] Nhận tín hiệu SIGINT, đang dừng an toàn...');
  stopping = true;
});
process.on('SIGTERM', () => {
  console.log('\n[Worker] Nhận tín hiệu SIGTERM, đang dừng an toàn...');
  stopping = true;
});

function sleep(ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    if (stopping) {
      clearTimeout(timer);
      resolve();
    }
  });
}

async function postGas(payload) {
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
    redirect: 'follow',
  });
  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} từ GAS Web App.`);
  }
  if (!contentType.includes('json')) {
    const text = await res.text();
    throw new Error(`Phản hồi không phải JSON (${contentType || 'unknown'}): ${text.slice(0, 120)}`);
  }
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
  await sleep(1500);
  return `https://drive.google.com/#replace-with-output-for-${encodeURIComponent(job.id)}`;
}

async function loop() {
  let token = await login();
  console.log('[Worker] Đã đăng nhập và bắt đầu theo dõi hàng đợi AI_Jobs (POST claimNextAiJob)...');

  while (!stopping) {
    try {
      let data = await postGas({ action: 'claimNextAiJob', token });
      if (data.code === 'UNAUTHORIZED') {
        token = await login();
        continue;
      }

      // Fallback to POST getPendingJobs if server runs an older version without claimNextAiJob
      if (!data.ok && /không hợp lệ/i.test(data.message || '')) {
        const listRes = await postGas({ action: 'getPendingJobs', token });
        if (listRes.code === 'UNAUTHORIZED') {
          token = await login();
          continue;
        }
        const firstPending = Array.isArray(listRes.jobs) ? listRes.jobs[0] : null;
        if (firstPending) {
          await postGas({ action: 'updateAiJob', token, jobId: firstPending.id, patch: { status: 'running' } });
          data = { ok: true, job: firstPending };
        } else {
          data = { ok: true, job: null };
        }
      }

      const job = data.job;
      if (job && job.id) {
        try {
          const resultUrl = await runJob(job);
          await postGas({ action: 'updateAiJob', token, jobId: job.id, patch: { status: 'done', resultUrl } });
          console.log(`[Worker] Hoàn tất ${job.id}: ${resultUrl}`);
        } catch (err) {
          await postGas({ action: 'updateAiJob', token, jobId: job.id, patch: { status: 'failed' } });
          console.error(`[Worker] Lỗi khi xử lý ${job.id}:`, err.message);
        }
        continue;
      }
    } catch (err) {
      console.error('[Worker] Lỗi vòng lặp poll:', err.message);
    }
    await sleep(POLL_MS);
  }
  console.log('[Worker] Đã dừng hẳn.');
}

loop().catch((err) => {
  console.error('[Worker] Dừng:', err.message);
  process.exit(1);
});
