// ─── app.js — Main chat logic ───

const CHIPS = {
  syllabus:    ['What topics are in this subject?','Summarise the syllabus','List all units','Create a subject overview DOCX','Generate a study plan PDF'],
  exams:       ['What are the exam rules?','When are end-semester exams?','How to apply for revaluation?','Generate exam schedule PDF','What is the passing mark?'],
  assessments: ['How is internal assessment calculated?','When is Unit Test 1?','Assignment submission rules?','Generate IA breakdown DOCX'],
  deadlines:   ['What are upcoming deadlines?','How to apply for extension?','Late submission penalty?','Generate deadline calendar PDF'],
  procedures:  ['How to apply for attendance shortage?','Steps to get hall ticket?','How to apply for transcript?','Generate procedure guide DOCX'],
  general:     ['What can you help me with?','Contact admin office?','Academic calendar?','Generate FAQ document PDF'],
};

let activeTopic = 'syllabus';
let chatHistory = [];   // [{role:'user'|'model', content:'...'}]
let sessions    = JSON.parse(localStorage.getItem('acadbot_sessions') || '[]');
let lastBotText = '';
let isConnected = false;

// ── INIT ──
window.addEventListener('DOMContentLoaded', () => {
  renderChips('syllabus');
  renderHistory();

  const savedKey = localStorage.getItem('acadbot_key');
  if (savedKey) {
    document.getElementById('api-key-input').value = savedKey;
    connectAPI(true);
  }

  const input = document.getElementById('chat-input');
  input.addEventListener('input', () => {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 120) + 'px';
    updateSendBtn();
  });
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  });

  updateSendBtn();
});

// ── API KEY ──
async function connectAPI(silent = false) {
  const key = document.getElementById('api-key-input').value.trim();
  if (!key) { setKeyStatus('Please enter your API key', false); return; }

  setKeyStatus('Connecting…', null);
  try {
    const res = await fetch('/api/configure', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ api_key: key })
    });
    const data = await res.json();
    if (data.success) {
      localStorage.setItem('acadbot_key', key);
      setKeyStatus('✓ Connected!', true);
      document.getElementById('status-dot').classList.add('online');
      document.getElementById('key-panel').classList.add('hidden');
      isConnected = true;
      if (!silent) addBotMessage('✅ Connected to Gemini 2.5 Flash! Ask me anything about your academics, or upload a syllabus file.', 'greeting', null);
      document.getElementById('empty-state') && (document.getElementById('empty-state').style.display = '');
    } else {
      setKeyStatus('❌ ' + data.error, false);
    }
  } catch(e) {
    setKeyStatus('❌ Connection failed: ' + e.message, false);
  }
}

function setKeyStatus(msg, ok) {
  const el = document.getElementById('key-status');
  el.textContent = msg;
  el.className = ok === true ? 'ok' : ok === false ? 'err' : '';
}

function toggleKeyPanel() {
  const p = document.getElementById('key-panel');
  p.classList.toggle('hidden');
}

// ── TOPIC ──
function setTopic(btn) {
  document.querySelectorAll('.topic-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  activeTopic = btn.dataset.topic;
  document.getElementById('ch-topic').textContent = 'Topic: ' + btn.textContent.trim();
  renderChips(activeTopic);
}

function renderChips(topic) {
  const bar = document.getElementById('chips-bar');
  bar.innerHTML = (CHIPS[topic] || CHIPS.general)
    .map(c => `<button class="chip" onclick="useChip(this)">${c}</button>`).join('');
}

function useChip(btn) {
  document.getElementById('chat-input').value = btn.textContent;
  document.getElementById('chat-input').dispatchEvent(new Event('input'));
  sendMessage();
}

// ── SEND MESSAGE ──
async function sendMessage() {
  const input   = document.getElementById('chat-input');
  const text    = input.value.trim();
  const files   = [...pendingFiles];

  if (!text && files.length === 0) return;
  if (!isConnected) {
    alert('Please connect your Gemini API key first (click 🔑 API Key in the top bar).');
    document.getElementById('key-panel').classList.remove('hidden');
    return;
  }

  // Clear input & files
  input.value = '';
  input.style.height = 'auto';
  clearFiles();
  updateSendBtn();

  // Hide empty state
  const es = document.getElementById('empty-state');
  if (es) es.style.display = 'none';

  // Show user message
  addUserMessage(text, files);

  // Analytics
  Analytics.query();
  if (files.length) Analytics.files(files.length);

  // Build form data
  const fd = new FormData();
  fd.append('message', text);
  fd.append('history', JSON.stringify(chatHistory));
  files.forEach(f => fd.append('files', f.raw));

  // Add to history
  chatHistory.push({ role: 'user', content: text || '[file upload]' });

  // Show typing
  const typingId = showTyping();

  try {
    const res = await fetch('/api/chat', { method: 'POST', body: fd });
    const data = await res.json();
    removeTyping(typingId);

    if (!data.success) {
      addBotMessage('❌ Error: ' + data.error, 'error', null);
      return;
    }

    lastBotText = data.reply;
    chatHistory.push({ role: 'model', content: data.reply });

    // Check for PDF/DOCX generation trigger
    let reply = data.reply;
    let genType = null;
    if (/generate.*pdf|create.*pdf|make.*pdf|pdf.*study|study.*plan/i.test(text)) genType = 'pdf';
    if (/generate.*docx|create.*docx|make.*docx|word.*doc/i.test(text)) genType = 'docx';

    addBotMessage(reply, data.intent, genType);
    if (genType) { triggerDocGen(genType, reply, text); Analytics.doc(); }

    saveSession(text);
    renderHistory();

  } catch(e) {
    removeTyping(typingId);
    addBotMessage('❌ Network error: ' + e.message, 'error', null);
  }
}

// ── RENDER MESSAGES ──
function addUserMessage(text, files) {
  const msgs = document.getElementById('messages');
  const now  = new Date().toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'});
  const div  = document.createElement('div');
  div.className = 'msg user';

  const filePreviews = files.map(f =>
    `<div class="file-prev">${f.icon} <span>${f.name}</span></div>`
  ).join('');

  div.innerHTML = `
    <div class="msg-av">You</div>
    <div class="msg-body">
      ${filePreviews}
      ${text ? `<div class="bubble">${escHtml(text)}</div>` : ''}
      <div class="msg-time">${now}</div>
    </div>`;
  msgs.appendChild(div);
  msgs.scrollTop = msgs.scrollHeight;
}

function addBotMessage(text, intent, genType) {
  const msgs = document.getElementById('messages');
  const now  = new Date().toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'});
  const div  = document.createElement('div');
  div.className = 'msg bot';

  let dlHTML = '';
  if (genType === 'pdf')  dlHTML = `<div class="dl-row"><button class="dl-btn pdf"  onclick="triggerDocGen('pdf',lastBotText,'')">📄 Download PDF</button></div>`;
  if (genType === 'docx') dlHTML = `<div class="dl-row"><button class="dl-btn docx" onclick="triggerDocGen('docx',lastBotText,'')">📃 Download DOCX</button></div>`;

  div.innerHTML = `
    <div class="msg-av">AB</div>
    <div class="msg-body">
      <div class="intent-tag">${intent || 'response'}</div>
      <div class="bubble">${formatMarkdown(text)}${dlHTML}</div>
      <div class="msg-time">${now}</div>
    </div>`;
  msgs.appendChild(div);
  msgs.scrollTop = msgs.scrollHeight;
}

function showTyping() {
  const msgs = document.getElementById('messages');
  const id   = 'typing-' + Date.now();
  const div  = document.createElement('div');
  div.id = id; div.className = 'msg bot';
  div.innerHTML = `<div class="msg-av">AB</div><div class="msg-body"><div class="bubble typing-dots"><div class="dot"></div><div class="dot"></div><div class="dot"></div></div></div>`;
  msgs.appendChild(div);
  msgs.scrollTop = msgs.scrollHeight;
  return id;
}
function removeTyping(id) { const el = document.getElementById(id); if (el) el.remove(); }

// ── EXPORT CHAT ──
async function exportChat(type) {
  const content = [...document.querySelectorAll('.bubble')]
    .map(b => b.innerText).join('\n\n---\n\n');
  await triggerDocGen(type, content, 'Chat Export');
}

// ── NEW CHAT ──
function newChat() {
  chatHistory = [];
  document.getElementById('messages').innerHTML = `
    <div class="empty-state" id="empty-state">
      <div class="es-icon">🎓</div>
      <h2>Hello! I'm AcadBot</h2>
      <p>Ask me anything about your syllabus, exams, assessments, deadlines, or procedures.<br>
      You can also <strong>upload files, PDFs, or images</strong> of your syllabus and I'll read them!</p>
      <div class="es-features">
        <span>📄 Read PDFs</span><span>🖼️ Read Images</span>
        <span>📝 Read DOCX/TXT</span><span>⬇️ Generate PDF/DOCX</span>
      </div>
    </div>`;
}

// ── SESSION HISTORY ──
function saveSession(text) {
  const session = {
    id:       Date.now(),
    snippet:  text.substring(0, 50),
    time:     new Date().toLocaleTimeString(),
    messages: JSON.parse(JSON.stringify(chatHistory))
  };
  sessions.unshift(session);
  if (sessions.length > 8) sessions.pop();
  localStorage.setItem('acadbot_sessions', JSON.stringify(sessions));
}

function renderHistory() {
  const list = document.getElementById('history-list');
  if (!sessions.length) {
    list.innerHTML = '<div class="no-history">No history yet</div>';
    return;
  }
  list.innerHTML = sessions.slice(0, 6).map((s, i) =>
    `<button class="history-item" onclick="loadSession(${i})" title="${s.snippet}">
      💬 ${s.snippet}…
      <span style="font-size:10px;color:var(--text3);margin-left:auto;flex-shrink:0">${s.time}</span>
    </button>`
  ).join('');
}

function loadSession(index) {
  const session = sessions[index];
  if (!session || !session.messages || session.messages.length === 0) return;

  chatHistory = JSON.parse(JSON.stringify(session.messages));

  const msgs = document.getElementById('messages');
  msgs.innerHTML = '';

  chatHistory.forEach(msg => {
    if (msg.role === 'user') {
      const div = document.createElement('div');
      div.className = 'msg user';
      div.innerHTML = `
        <div class="msg-av">You</div>
        <div class="msg-body">
          <div class="bubble">${escHtml(msg.content)}</div>
          <div class="msg-time">${session.time}</div>
        </div>`;
      msgs.appendChild(div);
    } else {
      const div = document.createElement('div');
      div.className = 'msg bot';
      div.innerHTML = `
        <div class="msg-av">AB</div>
        <div class="msg-body">
          <div class="intent-tag">history</div>
          <div class="bubble">${formatMarkdown(msg.content)}</div>
          <div class="msg-time">${session.time}</div>
        </div>`;
      msgs.appendChild(div);
    }
  });

  msgs.scrollTop = msgs.scrollHeight;

  document.querySelectorAll('.history-item').forEach((btn, i) => {
    btn.style.background = i === index ? 'var(--green-light)' : '';
    btn.style.color      = i === index ? 'var(--green-dark)'  : '';
  });
}

// ── HELPERS ──
function updateSendBtn() {
  const txt = document.getElementById('chat-input').value.trim();
  document.getElementById('send-btn').disabled = !txt && pendingFiles.length === 0;
}

function formatMarkdown(text) {
  return text
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/\*\*(.*?)\*\*/g,'<strong>$1</strong>')
    .replace(/\*(.*?)\*/g,'<em>$1</em>')
    .replace(/`(.*?)`/g,'<code>$1</code>')
    .replace(/^#{1,3} (.+)$/gm,'<h3>$1</h3>')
    .replace(/^[-•] (.+)$/gm,'<li>$1</li>')
    .replace(/(<li>[\s\S]*?<\/li>)/g, m => `<ul>${m}</ul>`)
    .replace(/\n{2,}/g,'</p><p>')
    .replace(/\n/g,'<br>');
}

function escHtml(t) {
  return t.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}
