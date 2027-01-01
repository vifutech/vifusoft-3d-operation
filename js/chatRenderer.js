/**
 * VIFUSOFT 3D Operational Hub — Safe Rich Chat Renderer for Linh Nhi (Gemini)
 * Supports:
 * - Markdown (headings, bold, italic, strikethrough, inline code, tables, lists, blockquotes, links, hr)
 * - Sanitized inline SVG diagrams & illustrations + SVG / @2x PNG download
 * - JSON Chart specs (```chart) rendered as responsive crisp SVG + SVG / @2x PNG download
 * - Downloadable generated documents (```file:name.ext) for .doc, .csv (BOM), .pdf (print view), .md, .txt, .html, .json, .js, .css, .gs, .xml, .svg
 * - Standard code blocks with copy button
 * - Optional ```vifu-action JSON block extraction (createTask, updateTaskStatus, openPillar, switchView)
 */

import { escapeHtml, refreshIcons } from './ui.js?v=25';

const CHART_PALETTE = ['#0284c7', '#10b981', '#f97316', '#8b5cf6', '#eab308', '#e11d48', '#06b6d4', '#14b8a6'];

const ALLOWED_FILE_MIME = {
  txt: 'text/plain;charset=utf-8',
  md: 'text/markdown;charset=utf-8',
  csv: 'text/csv;charset=utf-8',
  json: 'application/json;charset=utf-8',
  html: 'text/html;charset=utf-8',
  htm: 'text/html;charset=utf-8',
  xml: 'application/xml;charset=utf-8',
  svg: 'image/svg+xml;charset=utf-8',
  js: 'text/javascript;charset=utf-8',
  mjs: 'text/javascript;charset=utf-8',
  css: 'text/css;charset=utf-8',
  gs: 'text/plain;charset=utf-8',
  sql: 'text/plain;charset=utf-8',
  doc: 'application/msword;charset=utf-8',
  docx: 'application/msword;charset=utf-8',
  pdf: 'text/html;charset=utf-8',
};

export function extractVifuAction(rawText) {
  let text = String(rawText || '');
  let suggestedAction = null;
  const re = /```vifu-action\s*([\s\S]*?)```/gi;
  text = text.replace(re, (_, jsonBody) => {
    try {
      const parsed = JSON.parse(String(jsonBody || '').trim());
      if (parsed && typeof parsed === 'object' && parsed.type && parsed.type !== 'createAiJob') {
        suggestedAction = parsed;
      }
    } catch {
      // Ignore malformed action block
    }
    return '';
  });
  return {
    cleanText: text.trim(),
    suggestedAction,
  };
}

export function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename || 'linh-nhi-file.txt';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function sanitizeChartColor(val, fallback = '#0284c7') {
  const s = String(val || '').trim();
  if (/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s)) return s;
  if (/^(rgba?|hsla?)\(\s*[\d.\s,%\/]+\)$/i.test(s)) return s;
  return fallback;
}

export function sanitizeSvg(rawSvg) {
  const trimmed = String(rawSvg || '').trim();
  if (!/<svg[\s>]/i.test(trimmed)) return '';
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(trimmed, 'image/svg+xml');
    if (doc.querySelector('parsererror')) return '';
    const svgEl = doc.querySelector('svg');
    if (!svgEl) return '';

    // Remove dangerous / executable / external-resource tags
    svgEl
      .querySelectorAll(
        'script, iframe, object, embed, foreignObject, link, meta, style, animate, animateTransform, animateMotion, set, use, image, audio, video, canvas, handler'
      )
      .forEach((n) => n.remove());

    // Strip on* handlers and unsafe href/xlink:href/src/style attributes
    const allEls = [svgEl, ...svgEl.querySelectorAll('*')];
    for (const el of allEls) {
      for (const attr of [...el.attributes]) {
        const name = attr.name.toLowerCase();
        const val = String(attr.value || '').trim();
        if (name.startsWith('on')) {
          el.removeAttribute(attr.name);
        } else if (name === 'href' || name === 'xlink:href' || name === 'src') {
          if (!/^#[A-Za-z0-9_\-:.]+$/.test(val)) {
            el.removeAttribute(attr.name);
          }
        } else if (name === 'style' && /expression\s*\(|javascript:|vbscript:|data:|url\s*\(/i.test(val)) {
          el.removeAttribute(attr.name);
        }
      }
    }

    if (!svgEl.getAttribute('xmlns')) {
      svgEl.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    }
    if (!svgEl.getAttribute('viewBox')) {
      const w = parseFloat(svgEl.getAttribute('width')) || 800;
      const h = parseFloat(svgEl.getAttribute('height')) || 480;
      svgEl.setAttribute('viewBox', `0 0 ${w} ${h}`);
    }
    svgEl.setAttribute('role', 'img');
    return new XMLSerializer().serializeToString(svgEl);
  } catch {
    return '';
  }
}

export async function svgMarkupToPngBlob(svgMarkup, scale = 2) {
  const safe = sanitizeSvg(svgMarkup);
  if (!safe) throw new Error('Dữ liệu SVG không hợp lệ.');
  const parser = new DOMParser();
  const doc = parser.parseFromString(safe, 'image/svg+xml');
  const svgEl = doc.querySelector('svg');
  const vb = (svgEl.getAttribute('viewBox') || '0 0 800 480').split(/\s+/).map(Number);
  const baseW = vb[2] > 0 ? vb[2] : parseFloat(svgEl.getAttribute('width')) || 800;
  const baseH = vb[3] > 0 ? vb[3] : parseFloat(svgEl.getAttribute('height')) || 480;

  if (!svgEl.getAttribute('width')) svgEl.setAttribute('width', String(baseW));
  if (!svgEl.getAttribute('height')) svgEl.setAttribute('height', String(baseH));
  const serialized = new XMLSerializer().serializeToString(svgEl);

  const img = new Image();
  const svgBlob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  try {
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error('Không xuất được PNG từ SVG.'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(baseW * scale);
    canvas.height = Math.round(baseH * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Trình duyệt không tạo được tệp PNG.'));
      }, 'image/png');
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

function niceNumber(val) {
  const n = Number(val) || 0;
  if (Math.abs(n) >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
  if (Math.abs(n) >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (Math.abs(n) >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

function xmlEsc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildChartSvg(rawSpec) {
  let spec;
  try {
    spec = typeof rawSpec === 'string' ? JSON.parse(rawSpec) : rawSpec;
  } catch {
    return null;
  }
  if (!spec || typeof spec !== 'object') return null;

  const type = String(spec.type || 'bar').toLowerCase();
  const title = String(spec.title || 'Biểu đồ trực quan');
  const labels = Array.isArray(spec.labels) ? spec.labels.map(String) : [];

  let datasets = [];
  if (Array.isArray(spec.datasets) && spec.datasets.length) {
    datasets = spec.datasets.map((ds, i) => ({
      label: String(ds.label || `Dữ liệu ${i + 1}`),
      data: Array.isArray(ds.data) ? ds.data.map((v) => Number(v) || 0) : [],
      color: sanitizeChartColor(ds.color, CHART_PALETTE[i % CHART_PALETTE.length]),
    }));
  } else if (Array.isArray(spec.values)) {
    datasets = [
      {
        label: String(spec.seriesLabel || 'Giá trị'),
        data: spec.values.map((v) => Number(v) || 0),
        color: CHART_PALETTE[0],
      },
    ];
  }
  if (!labels.length || !datasets.length) return null;

  const W = 720;
  const H = 400;
  const font = "font-family=\"'Be Vietnam Pro', system-ui, sans-serif\"";

  if (type === 'pie' || type === 'donut') {
    const data = datasets[0].data;
    const total = data.reduce((s, v) => s + Math.max(0, v), 0) || 1;
    const cx = 210;
    const cy = 220;
    const rOuter = 128;
    const rInner = type === 'donut' ? 68 : 0;
    let angle = -Math.PI / 2;

    const slices = labels.map((lbl, idx) => {
      const val = Math.max(0, Number(data[idx]) || 0);
      const frac = val / total;
      const start = angle;
      const end = angle + frac * Math.PI * 2;
      angle = end;
      const color = sanitizeChartColor(
        Array.isArray(spec.colors) ? spec.colors[idx] : '',
        CHART_PALETTE[idx % CHART_PALETTE.length]
      );
      if (frac <= 0) return { lbl, val, frac, color, path: '' };
      if (frac >= 0.9999) {
        const path =
          rInner > 0
            ? `M ${cx} ${cy - rOuter} A ${rOuter} ${rOuter} 0 1 1 ${cx - 0.01} ${cy - rOuter} Z M ${cx} ${cy - rInner} A ${rInner} ${rInner} 0 1 0 ${cx - 0.01} ${cy - rInner} Z`
            : `M ${cx} ${cy - rOuter} A ${rOuter} ${rOuter} 0 1 1 ${cx - 0.01} ${cy - rOuter} Z`;
        return { lbl, val, frac, color, path };
      }
      const x1 = cx + rOuter * Math.cos(start);
      const y1 = cy + rOuter * Math.sin(start);
      const x2 = cx + rOuter * Math.cos(end);
      const y2 = cy + rOuter * Math.sin(end);
      const large = frac > 0.5 ? 1 : 0;
      let path;
      if (rInner > 0) {
        const ix1 = cx + rInner * Math.cos(end);
        const iy1 = cy + rInner * Math.sin(end);
        const ix2 = cx + rInner * Math.cos(start);
        const iy2 = cy + rInner * Math.sin(start);
        path = `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${rOuter} ${rOuter} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} L ${ix1.toFixed(2)} ${iy1.toFixed(2)} A ${rInner} ${rInner} 0 ${large} 0 ${ix2.toFixed(2)} ${iy2.toFixed(2)} Z`;
      } else {
        path = `M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${rOuter} ${rOuter} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
      }
      return { lbl, val, frac, color, path };
    });

    const legendItems = slices
      .slice(0, 10)
      .map(
        (s, i) => `
        <g transform="translate(385, ${102 + i * 28})">
          <rect width="14" height="14" rx="4" fill="${s.color}" />
          <text x="22" y="11.5" font-size="12.5" fill="#0f294a" font-weight="600" ${font}>${xmlEsc(s.lbl.slice(0, 24))}</text>
          <text x="305" y="11.5" text-anchor="end" font-size="12" fill="#475569" font-weight="600" ${font}>${niceNumber(s.val)} (${Math.round(s.frac * 100)}%)</text>
        </g>`
      )
      .join('');

    const centerText =
      type === 'donut'
        ? `<text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="22" font-weight="700" fill="#081c38" ${font}>${niceNumber(total)}</text>
           <text x="${cx}" y="${cy + 16}" text-anchor="middle" font-size="11.5" fill="#64748b" ${font}>Tổng cộng</text>`
        : '';

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <rect width="${W}" height="${H}" rx="18" fill="#f8fbff" />
      <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="17" fill="none" stroke="#dbeafe" stroke-width="1.5" />
      <text x="28" y="40" font-size="17" font-weight="700" fill="#081c38" ${font}>${xmlEsc(title)}</text>
      <line x1="28" y1="54" x2="${W - 28}" y2="54" stroke="#e2e8f0" stroke-width="1" />
      ${slices.map((s) => (s.path ? `<path d="${s.path}" fill="${s.color}" fill-rule="evenodd" stroke="#f8fbff" stroke-width="2" />` : '')).join('')}
      ${centerText}
      ${legendItems}
    </svg>`;
  }

  // Bar / Horizontal Bar / Line charts
  const padL = type === 'horizontalbar' ? 148 : 60;
  const padR = 28;
  const padT = 82;
  const padB = datasets.length > 1 ? 74 : 52;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const maxVal = Math.max(1, ...datasets.flatMap((ds) => ds.data.map((v) => Math.max(0, v))));
  const niceMax = Math.ceil((maxVal * 1.12) / Math.pow(10, Math.max(0, Math.floor(Math.log10(maxVal)) - 1))) * Math.pow(10, Math.max(0, Math.floor(Math.log10(maxVal)) - 1)) || maxVal;

  const legend =
    datasets.length > 1
      ? datasets
          .map(
            (ds, i) => `
          <g transform="translate(${padL + i * 140}, ${H - 28})">
            <rect width="12" height="12" rx="3" fill="${ds.color}" />
            <text x="18" y="10.5" font-size="12" fill="#334155" font-weight="600" ${font}>${xmlEsc(ds.label.slice(0, 18))}</text>
          </g>`
          )
          .join('')
      : '';

  let body = '';

  if (type === 'horizontalbar') {
    const slotH = plotH / labels.length;
    const barH = Math.min(26, (slotH * 0.72) / datasets.length);
    for (let i = 0; i <= 4; i++) {
      const gx = padL + (plotW * i) / 4;
      body += `<line x1="${gx}" y1="${padT}" x2="${gx}" y2="${padT + plotH}" stroke="#e2e8f0" stroke-dasharray="4 4" />`;
      body += `<text x="${gx}" y="${padT + plotH + 18}" text-anchor="middle" font-size="11" fill="#64748b" ${font}>${niceNumber((niceMax * i) / 4)}</text>`;
    }
    labels.forEach((lbl, idx) => {
      const cy = padT + slotH * idx + slotH / 2;
      body += `<text x="${padL - 10}" y="${cy + 4}" text-anchor="end" font-size="12" fill="#0f294a" font-weight="600" ${font}>${xmlEsc(lbl.slice(0, 20))}</text>`;
      datasets.forEach((ds, di) => {
        const val = Math.max(0, Number(ds.data[idx]) || 0);
        const bw = (val / niceMax) * plotW;
        const by = cy - (datasets.length * barH) / 2 + di * barH;
        body += `<rect x="${padL}" y="${by + 1}" width="${bw.toFixed(1)}" height="${Math.max(4, barH - 2).toFixed(1)}" rx="5" fill="${ds.color}" />`;
        body += `<text x="${(padL + bw + 6).toFixed(1)}" y="${(by + barH / 2 + 4).toFixed(1)}" font-size="11" font-weight="700" fill="#0f294a" ${font}>${niceNumber(val)}</text>`;
      });
    });
  } else {
    // Horizontal gridlines
    for (let i = 0; i <= 4; i++) {
      const gy = padT + plotH - (plotH * i) / 4;
      body += `<line x1="${padL}" y1="${gy}" x2="${padL + plotW}" y2="${gy}" stroke="#e2e8f0" ${i === 0 ? '' : 'stroke-dasharray="4 4"'} />`;
      body += `<text x="${padL - 10}" y="${gy + 4}" text-anchor="end" font-size="11" fill="#64748b" ${font}>${niceNumber((niceMax * i) / 4)}</text>`;
    }

    const slotW = plotW / labels.length;
    labels.forEach((lbl, idx) => {
      const cx = padL + slotW * idx + slotW / 2;
      const shortLbl = lbl.length > 14 ? lbl.slice(0, 13) + '…' : lbl;
      body += `<text x="${cx}" y="${padT + plotH + 20}" text-anchor="middle" font-size="11.5" fill="#334155" font-weight="600" ${font}>${xmlEsc(shortLbl)}</text>`;
    });

    if (type === 'line') {
      datasets.forEach((ds) => {
        const pts = labels.map((_, idx) => {
          const val = Math.max(0, Number(ds.data[idx]) || 0);
          const px = padL + slotW * idx + slotW / 2;
          const py = padT + plotH - (val / niceMax) * plotH;
          return { px, py, val };
        });
        const dLine = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.px.toFixed(1)} ${p.py.toFixed(1)}`).join(' ');
        const dArea = `${dLine} L ${pts[pts.length - 1].px.toFixed(1)} ${padT + plotH} L ${pts[0].px.toFixed(1)} ${padT + plotH} Z`;
        body += `<path d="${dArea}" fill="${ds.color}" opacity="0.12" />`;
        body += `<path d="${dLine}" fill="none" stroke="${ds.color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />`;
        pts.forEach((p) => {
          body += `<circle cx="${p.px.toFixed(1)}" cy="${p.py.toFixed(1)}" r="4.5" fill="#ffffff" stroke="${ds.color}" stroke-width="2.5" />`;
          body += `<text x="${p.px.toFixed(1)}" y="${(p.py - 10).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="#0f294a" ${font}>${niceNumber(p.val)}</text>`;
        });
      });
    } else {
      const groupW = slotW * 0.68;
      const barW = Math.min(44, groupW / datasets.length);
      datasets.forEach((ds, di) => {
        labels.forEach((_, idx) => {
          const val = Math.max(0, Number(ds.data[idx]) || 0);
          const bh = (val / niceMax) * plotH;
          const bx = padL + slotW * idx + slotW / 2 - (datasets.length * barW) / 2 + di * barW;
          const by = padT + plotH - bh;
          const color = sanitizeChartColor(
            datasets.length === 1 && Array.isArray(spec.colors) ? spec.colors[idx] : '',
            ds.color
          );
          body += `<rect x="${(bx + 2).toFixed(1)}" y="${by.toFixed(1)}" width="${Math.max(6, barW - 4).toFixed(1)}" height="${bh.toFixed(1)}" rx="5" fill="${color}" />`;
          body += `<text x="${(bx + barW / 2).toFixed(1)}" y="${(by - 6).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="#0f294a" ${font}>${niceNumber(val)}</text>`;
        });
      });
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
    <rect width="${W}" height="${H}" rx="18" fill="#f8fbff" />
    <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="17" fill="none" stroke="#dbeafe" stroke-width="1.5" />
    <text x="28" y="40" font-size="17" font-weight="700" fill="#081c38" ${font}>${xmlEsc(title)}</text>
    <line x1="28" y1="54" x2="${W - 28}" y2="54" stroke="#e2e8f0" stroke-width="1" />
    ${body}
    ${legend}
  </svg>`;
}

function renderInlineMarkdown(escapedLine) {
  let out = escapedLine;
  // Inline code protected by tokens
  const codes = [];
  out = out.replace(/`([^`]+)`/g, (_, c) => {
    const idx = codes.length;
    codes.push(`<code class="md-inline-code">${c}</code>`);
    return `\x00CODE${idx}\x00`;
  });
  // Safe links [label](url)
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer" class="md-link">$1</a>');
  // Bold + italic
  out = out.replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>');
  // Bold
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/__([^_]+)__/g, '<strong>$1</strong>');
  // Strikethrough
  out = out.replace(/~~([^~]+)~~/g, '<del>$1</del>');
  // Italic
  out = out.replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>');
  out = out.replace(/\x00CODE(\d+)\x00/g, (_, i) => codes[Number(i)] || '');
  return out;
}

export function markdownToSafeHtml(rawMd) {
  const lines = String(rawMd || '').replace(/\r\n/g, '\n').split('\n');
  const html = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      html.push('<hr class="md-hr" />');
      i++;
      continue;
    }

    // Headings
    const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      const lvl = Math.min(4, hMatch[1].length);
      html.push(`<h${lvl} class="md-h md-h${lvl}">${renderInlineMarkdown(escapeHtml(hMatch[2]))}</h${lvl}>`);
      i++;
      continue;
    }

    // Blockquote
    if (/^>\s?/.test(trimmed)) {
      const bqLines = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        bqLines.push(renderInlineMarkdown(escapeHtml(lines[i].trim().replace(/^>\s?/, ''))));
        i++;
      }
      html.push(`<blockquote class="md-quote">${bqLines.join('<br />')}</blockquote>`);
      continue;
    }

    // Table (header | next line separator |---)
    if (trimmed.includes('|') && i + 1 < lines.length && /^\s*\|?[\s:\-]+\|[\s:\-|]+\|?\s*$/.test(lines[i + 1])) {
      const parseRow = (rowStr) =>
        rowStr
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((cell) => renderInlineMarkdown(escapeHtml(cell.trim())));

      const headers = parseRow(lines[i]);
      i += 2;
      const bodyRows = [];
      while (i < lines.length && lines[i].trim().includes('|') && !/^\s*$/.test(lines[i])) {
        bodyRows.push(parseRow(lines[i]));
        i++;
      }
      html.push(
        `<div class="md-table-wrap"><table class="md-table"><thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${bodyRows
          .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`)
          .join('')}</tbody></table></div>`
      );
      continue;
    }

    // Unordered list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInlineMarkdown(escapeHtml(lines[i].trim().replace(/^[-*+]\s+/, '')))}</li>`);
        i++;
      }
      html.push(`<ul class="md-list">${items.join('')}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInlineMarkdown(escapeHtml(lines[i].trim().replace(/^\d+\.\s+/, '')))}</li>`);
        i++;
      }
      html.push(`<ol class="md-list is-ordered">${items.join('')}</ol>`);
      continue;
    }

    // Paragraph (preserve soft line breaks inside a contiguous paragraph)
    const pLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,4}\s|>\s?|[-*+]\s|\d+\.\s|(-{3,}|\*{3,}|_{3,})$)/.test(lines[i].trim()) &&
      !(lines[i].includes('|') && i + 1 < lines.length && /^\s*\|?[\s:\-]+\|[\s:\-|]+\|?\s*$/.test(lines[i + 1]))
    ) {
      pLines.push(renderInlineMarkdown(escapeHtml(lines[i])));
      i++;
    }
    html.push(`<p class="md-p">${pLines.join('<br />')}</p>`);
  }

  return html.join('');
}

function sanitizeHtmlFragment(rawHtml) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(String(rawHtml || ''), 'text/html');
  doc
    .querySelectorAll('script, style, iframe, object, embed, link, meta[http-equiv], base, form, input, button, textarea, select')
    .forEach((n) => n.remove());
  doc.querySelectorAll('*').forEach((el) => {
    for (const attr of [...el.attributes]) {
      const name = attr.name.toLowerCase();
      const val = String(attr.value || '').trim();
      if (name.startsWith('on')) {
        el.removeAttribute(attr.name);
      } else if (
        (name === 'href' || name === 'src' || name === 'xlink:href' || name === 'action' || name === 'formaction') &&
        (/^\s*(javascript:|vbscript:)/i.test(val) ||
          (/^\s*data:/i.test(val) && !/^\s*data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(val)))
      ) {
        el.removeAttribute(attr.name);
      } else if (name === 'style' && /expression\s*\(|javascript:|vbscript:|url\s*\(/i.test(val)) {
        el.removeAttribute(attr.name);
      }
    }
  });
  return doc.body ? doc.body.innerHTML : '';
}

export function buildStyledDocHtml(title, bodyContent, isWord = false) {
  const isAlreadyHtml = /<!doctype\s+html|<html[\s>]/i.test(bodyContent);
  const bodyHtml = isAlreadyHtml ? sanitizeHtmlFragment(bodyContent) : markdownToSafeHtml(bodyContent);
  const wordNs = isWord ? ' xmlns:w="urn:schemas-microsoft-com:office:word"' : '';
  return `<!DOCTYPE html>
<html lang="vi"${wordNs}>
<head>
<meta charset="UTF-8" />
<title>${xmlEsc(title)}</title>
<style>
  @page { size: A4; margin: 18mm 16mm; }
  body { font-family: 'Be Vietnam Pro', Calibri, Arial, sans-serif; color: #0f294a; line-height: 1.55; font-size: 11pt; margin: 0; padding: 24px; }
  h1, h2, h3, h4 { color: #0d3360; margin: 14px 0 6px; }
  h1 { font-size: 18pt; border-bottom: 2px solid #0284c7; padding-bottom: 6px; }
  h2 { font-size: 14pt; }
  h3 { font-size: 12pt; }
  p { margin: 6px 0; }
  ul, ol { margin: 6px 0 8px 20px; }
  table { border-collapse: collapse; width: 100%; margin: 10px 0; font-size: 10pt; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
  th { background: #0d3360; color: #ffffff; font-weight: 700; }
  tr:nth-child(even) td { background: #f1f5f9; }
  blockquote { border-left: 3px solid #0284c7; padding: 6px 12px; margin: 8px 0; background: #f0f9ff; }
  code { background: #e2e8f0; padding: 1px 4px; border-radius: 3px; font-family: Consolas, monospace; font-size: 9.5pt; }
  .doc-meta { font-size: 9pt; color: #64748b; margin-top: 24px; border-top: 1px solid #e2e8f0; padding-top: 8px; }
  @media print { body { padding: 0; } }
</style>
</head>
<body>
${bodyHtml}
<div class="doc-meta">Tạo bởi Linh Nhi — VIFUSOFT 3D Operational Hub</div>
</body>
</html>`;
}

function createMediaCard(svgMarkup, title, onToast) {
  const safeSvg = sanitizeSvg(svgMarkup);
  const card = document.createElement('div');
  card.className = 'chat-media-card';
  const head = document.createElement('div');
  head.className = 'chat-media-head';
  head.innerHTML = `<span class="chat-media-title"><i data-lucide="image"></i><span>${escapeHtml(title)}</span></span>`;

  const btns = document.createElement('div');
  btns.className = 'chat-media-actions';

  const dlSvg = document.createElement('button');
  dlSvg.type = 'button';
  dlSvg.className = 'btn btn-glass btn-sm';
  dlSvg.innerHTML = '<i data-lucide="download"></i><span>SVG</span>';
  dlSvg.addEventListener('click', () => {
    downloadBlob(new Blob([safeSvg], { type: 'image/svg+xml;charset=utf-8' }), `${slugify(title)}.svg`);
    onToast?.('Đã tải tệp SVG.', 'success');
  });

  const dlPng = document.createElement('button');
  dlPng.type = 'button';
  dlPng.className = 'btn btn-primary btn-sm';
  dlPng.innerHTML = '<i data-lucide="image-down"></i><span>PNG</span>';
  dlPng.addEventListener('click', async () => {
    dlPng.disabled = true;
    try {
      const pngBlob = await svgMarkupToPngBlob(safeSvg, 2);
      downloadBlob(pngBlob, `${slugify(title)}.png`);
      onToast?.('Đã xuất ảnh PNG độ phân giải cao (@2x).', 'success');
    } catch (err) {
      onToast?.(err.message || 'Không xuất được PNG.', 'error');
    } finally {
      dlPng.disabled = false;
    }
  });

  btns.append(dlSvg, dlPng);
  head.appendChild(btns);

  const stage = document.createElement('div');
  stage.className = 'chat-media-stage';
  stage.innerHTML = safeSvg;

  card.append(head, stage);
  return card;
}

function slugify(str) {
  return (
    String(str || 'linh-nhi-visual')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'linh-nhi-visual'
  );
}

function createFileCard(filename, content, onToast) {
  const safeName = String(filename || 'tai-lieu.txt').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'tai-lieu.txt';
  const ext = (safeName.split('.').pop() || 'txt').toLowerCase();
  const mime = ALLOWED_FILE_MIME[ext] || 'text/plain;charset=utf-8';
  const sizeBytes = new Blob([content]).size;

  const card = document.createElement('div');
  card.className = 'chat-file-card';

  const iconName =
    ext === 'csv'
      ? 'table-2'
      : ext === 'pdf'
      ? 'file-text'
      : ext === 'doc' || ext === 'docx'
      ? 'file-type-2'
      : ext === 'html' || ext === 'js' || ext === 'css' || ext === 'json' || ext === 'gs'
      ? 'file-code-2'
      : 'file-text';

  card.innerHTML = `
    <div class="chat-file-meta">
      <span class="chat-file-icon"><i data-lucide="${iconName}"></i></span>
      <div class="chat-file-info">
        <div class="chat-file-name">${escapeHtml(safeName)}</div>
        <div class="chat-file-sub tabular">${ext.toUpperCase()} • ${formatBytes(sizeBytes)}</div>
      </div>
    </div>
    <div class="chat-file-actions"></div>
  `;

  const actions = card.querySelector('.chat-file-actions');

  if (ext === 'pdf') {
    const printBtn = document.createElement('button');
    printBtn.type = 'button';
    printBtn.className = 'btn btn-primary btn-sm';
    printBtn.innerHTML = '<i data-lucide="printer"></i><span>In / Lưu PDF</span>';
    printBtn.addEventListener('click', () => {
      const safeDoc = buildStyledDocHtml(safeName.replace(/\.pdf$/i, ''), content, false);
      const blobUrl = URL.createObjectURL(new Blob([safeDoc], { type: 'text/html;charset=utf-8' }));
      const win = window.open(blobUrl, '_blank', 'noopener,noreferrer,width=900,height=700');
      if (!win) {
        URL.revokeObjectURL(blobUrl);
        onToast?.('Trình duyệt chặn cửa sổ bật lên. Hãy dùng nút Tải HTML.', 'error');
        return;
      }
      setTimeout(() => {
        try {
          win.focus();
          win.print();
        } catch {
          // Cross-origin isolated print fallback ignored
        }
      }, 450);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    });
    const htmlBtn = document.createElement('button');
    htmlBtn.type = 'button';
    htmlBtn.className = 'btn btn-glass btn-sm';
    htmlBtn.innerHTML = '<i data-lucide="download"></i><span>HTML</span>';
    htmlBtn.addEventListener('click', () => {
      const htmlDoc = buildStyledDocHtml(safeName.replace(/\.pdf$/i, ''), content, false);
      downloadBlob(new Blob([htmlDoc], { type: 'text/html;charset=utf-8' }), safeName.replace(/\.pdf$/i, '.html'));
      onToast?.('Đã tải bản HTML in PDF.', 'success');
    });
    actions.append(printBtn, htmlBtn);
  } else {
    const dlBtn = document.createElement('button');
    dlBtn.type = 'button';
    dlBtn.className = 'btn btn-primary btn-sm';
    dlBtn.innerHTML = '<i data-lucide="download"></i><span>Tải xuống</span>';
    dlBtn.addEventListener('click', () => {
      let payload = content;
      let outName = safeName;
      if (ext === 'csv') {
        payload = content.startsWith('\uFEFF') ? content : `\uFEFF${content}`;
      } else if (ext === 'doc' || ext === 'docx') {
        payload = buildStyledDocHtml(safeName.replace(/\.docx?$/i, ''), content, true);
        if (ext === 'docx') outName = safeName.replace(/\.docx$/i, '.doc');
      }
      downloadBlob(new Blob([payload], { type: mime }), outName);
      onToast?.(`Đã tải xuống ${outName}.`, 'success');
    });
    actions.appendChild(dlBtn);
  }

  return card;
}

function createCodeCard(lang, code, onToast) {
  const wrap = document.createElement('div');
  wrap.className = 'chat-code-card';
  wrap.innerHTML = `
    <div class="chat-code-head">
      <span class="chat-code-lang">${escapeHtml(lang || 'code')}</span>
      <button type="button" class="chat-code-copy">
        <i data-lucide="copy"></i><span>Sao chép</span>
      </button>
    </div>
    <pre class="chat-code-pre"><code>${escapeHtml(code)}</code></pre>
  `;
  wrap.querySelector('.chat-code-copy')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(code);
      onToast?.('Đã sao chép mã nguồn.', 'success');
    } catch {
      onToast?.('Không truy cập được clipboard.', 'error');
    }
  });
  return wrap;
}

export function renderRichBotContent(containerEl, rawText, { onToast, onGenerateImageFallback } = {}) {
  containerEl.innerHTML = '';
  const text = String(rawText || '');
  const fenceRe = /```([^\n`]*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match;

  while ((match = fenceRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      const mdPart = text.slice(lastIndex, match.index);
      if (mdPart.trim()) {
        const mdEl = document.createElement('div');
        mdEl.className = 'chat-rich-md';
        mdEl.innerHTML = markdownToSafeHtml(mdPart);
        containerEl.appendChild(mdEl);
      }
    }

    const header = String(match[1] || '').trim();
    const body = match[2] || '';

    if (/^file:(.+)$/i.test(header)) {
      const fname = header.replace(/^file:/i, '').trim();
      containerEl.appendChild(createFileCard(fname, body.trim(), onToast));
    } else if (/^svg$/i.test(header)) {
      const safeSvg = sanitizeSvg(body);
      if (safeSvg) {
        containerEl.appendChild(createMediaCard(safeSvg, 'Sơ đồ / Hình ảnh SVG', onToast));
      } else {
        containerEl.appendChild(createCodeCard('svg', body.trim(), onToast));
      }
    } else if (/^chart$/i.test(header)) {
      const svgChart = buildChartSvg(body.trim());
      if (svgChart) {
        let title = 'Biểu đồ dữ liệu';
        try {
          title = JSON.parse(body.trim()).title || title;
        } catch {
          // ignore
        }
        containerEl.appendChild(createMediaCard(svgChart, title, onToast));
      } else {
        containerEl.appendChild(createCodeCard('chart', body.trim(), onToast));
      }
    } else if (/^image-prompt$/i.test(header)) {
      const slot = document.createElement('div');
      slot.className = 'chat-media-card';
      slot.innerHTML = `<div class="chat-media-head"><span class="chat-media-title"><i data-lucide="sparkles"></i><span>Đang dựng minh họa…</span></span></div><div class="chat-media-stage"><p class="md-p" style="padding:12px;margin:0;color:var(--text-secondary)">${escapeHtml(body.trim())}</p></div>`;
      containerEl.appendChild(slot);
      if (typeof onGenerateImageFallback === 'function') {
        onGenerateImageFallback(body.trim(), slot, (svgMarkup, title) => {
          const mediaCard = createMediaCard(svgMarkup, title || 'Minh họa AI', onToast);
          slot.replaceWith(mediaCard);
          refreshIcons(mediaCard);
        });
      }
    } else {
      containerEl.appendChild(createCodeCard(header, body.replace(/\n$/, ''), onToast));
    }

    lastIndex = fenceRe.lastIndex;
  }

  if (lastIndex < text.length) {
    const rest = text.slice(lastIndex);
    if (rest.trim()) {
      const mdEl = document.createElement('div');
      mdEl.className = 'chat-rich-md';
      mdEl.innerHTML = markdownToSafeHtml(rest);
      containerEl.appendChild(mdEl);
    }
  }

  refreshIcons(containerEl);
}
