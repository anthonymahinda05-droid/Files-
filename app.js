'use strict';

// ---- Libraries loaded only when needed (then cached by the service worker) ----
const LIBS = {
  pdf:    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  pdfWorker: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
  mammoth:'https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js',
  xlsx:   'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'
};
const loaded = {};
function loadScript(url) {
  if (!loaded[url]) {
    loaded[url] = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = url; s.onload = resolve;
      s.onerror = () => { delete loaded[url]; reject(new Error('Could not load the viewer library. Check your connection and try again.')); };
      document.head.appendChild(s);
    });
  }
  return loaded[url];
}

// ---- Elements ----
const $ = id => document.getElementById(id);
const picker = $('picker'), home = $('home'), viewer = $('viewer'), title = $('title'), drop = $('drop');
let currentUrl = null;

$('openBtn').addEventListener('click', () => picker.click());
picker.addEventListener('change', () => { if (picker.files[0]) openFile(picker.files[0]); picker.value = ''; });

// Drag and drop
['dragenter', 'dragover'].forEach(e => drop.addEventListener(e, ev => { ev.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(e => drop.addEventListener(e, ev => { ev.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', ev => { const f = ev.dataTransfer.files[0]; if (f) openFile(f); });

// Opened from the OS "Open with" menu (installed PWA, supported browsers)
if ('launchQueue' in window) {
  launchQueue.setConsumer(async params => {
    if (params.files && params.files.length) openFile(await params.files[0].getFile());
  });
}

// ---- Helpers ----
const ext = f => (f.name.split('.').pop() || '').toLowerCase();
const TEXT_EXT = ['txt','md','log','json','xml','html','htm','css','js','ts','py','java','c','cpp','h','cs','go','rs','sh','yml','yaml','ini','cfg','toml','sql','rtf','csv','tsv'];

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
function message(text) { viewer.replaceChildren(el('div', 'msg', text)); }
function objectUrl(file) { currentUrl = URL.createObjectURL(file); return currentUrl; }

// ---- Main entry ----
async function openFile(file) {
  if (currentUrl) { URL.revokeObjectURL(currentUrl); currentUrl = null; }
  title.textContent = file.name;
  home.hidden = true; viewer.hidden = false;
  message('Opening…');
  const e = ext(file), type = file.type;
  try {
    if (type.startsWith('image/')) return showMedia('img', file);
    if (type.startsWith('audio/')) return showMedia('audio', file);
    if (type.startsWith('video/')) return showMedia('video', file);
    if (e === 'pdf' || type === 'application/pdf') return await showPdf(file);
    if (e === 'docx') return await showDocx(file);
    if (['xlsx','xls','xlsm','ods'].includes(e)) return await showSheet(file);
    if (e === 'csv' || e === 'tsv') return await showCsv(file, e === 'tsv' ? '\t' : ',');
    if (type.startsWith('text/') || TEXT_EXT.includes(e)) return await showText(file);
    showUnsupported(file);
  } catch (err) {
    message('Could not open this file. ' + err.message);
  }
}

function showMedia(tag, file) {
  const m = el(tag);
  m.src = objectUrl(file);
  if (tag !== 'img') m.controls = true;
  if (tag === 'img') m.alt = file.name;
  viewer.replaceChildren(m);
}

async function showText(file) {
  viewer.replaceChildren(el('pre', '', await file.text())); // textContent: never runs HTML or scripts
}

// Small CSV parser that handles quoted fields
function parseCsv(text, sep) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
async function showCsv(file, sep) {
  const rows = parseCsv(await file.text(), sep);
  const table = el('table');
  rows.slice(0, 5000).forEach((r, i) => {
    const tr = el('tr');
    r.forEach(c => tr.appendChild(el(i === 0 ? 'th' : 'td', '', c)));
    table.appendChild(tr);
  });
  const wrap = el('div', 'scroll'); wrap.appendChild(table);
  viewer.replaceChildren(wrap);
}

async function showPdf(file) {
  await loadScript(LIBS.pdf);
  pdfjsLib.GlobalWorkerOptions.workerSrc = LIBS.pdfWorker;
  const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
  viewer.replaceChildren();
  const width = Math.min(viewer.clientWidth || 360, 1000);
  const dpr = window.devicePixelRatio || 1;
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: (width / base.width) * dpr });
    const canvas = el('canvas');
    canvas.width = vp.width; canvas.height = vp.height;
    viewer.appendChild(canvas);           // pages appear as they render
    await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
  }
}

async function showDocx(file) {
  await loadScript(LIBS.mammoth);
  const result = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
  const doc = el('div', 'doc');
  doc.innerHTML = result.value;
  doc.querySelectorAll('a').forEach(a => { a.target = '_blank'; a.rel = 'noopener noreferrer'; });
  viewer.replaceChildren(doc);
}

async function showSheet(file) {
  await loadScript(LIBS.xlsx);
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const tabs = el('div', 'tabs'), body = el('div', 'scroll');
  const draw = name => {
    body.innerHTML = XLSX.utils.sheet_to_html(wb.Sheets[name]);
    [...tabs.children].forEach(b => b.setAttribute('aria-pressed', String(b.textContent === name)));
  };
  wb.SheetNames.forEach(name => {
    const b = el('button', '', name);
    b.addEventListener('click', () => draw(name));
    tabs.appendChild(b);
  });
  viewer.replaceChildren(tabs, body);
  draw(wb.SheetNames[0]);
}

function showUnsupported(file) {
  const box = el('div', 'msg');
  box.appendChild(el('p', '', 'This file type (' + (ext(file) || file.type || 'unknown') + ') can\u2019t be previewed here.'));
  const a = el('a', '', 'Save a copy');
  a.href = objectUrl(file); a.download = file.name;
  box.appendChild(a);
  viewer.replaceChildren(box);
}

// ---- Service worker (offline support) ----
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js'));
}
