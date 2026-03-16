// ─── fileHandler.js — File upload & preview ───

let pendingFiles = []; // [{name, icon, raw: File}]

function handleFiles(event) {
  const files = [...event.target.files];
  files.forEach(file => {
    const icon = getFileIcon(file.type, file.name);
    pendingFiles.push({ name: file.name, icon, raw: file });
  });
  renderFileChips();
  updateSendBtn();
  event.target.value = '';
}

function getFileIcon(mime, name) {
  if (mime.startsWith('image/'))        return '🖼️';
  if (mime === 'application/pdf')        return '📄';
  if (name.endsWith('.docx') || name.endsWith('.doc')) return '📝';
  if (name.endsWith('.csv'))             return '📊';
  return '📎';
}

function renderFileChips() {
  const fc = document.getElementById('file-chips');
  fc.innerHTML = pendingFiles.map((f, i) =>
    `<span class="fchip">${f.icon} ${f.name} <span class="rm" onclick="removeFile(${i})">×</span></span>`
  ).join('');
}

function removeFile(i) {
  pendingFiles.splice(i, 1);
  renderFileChips();
  updateSendBtn();
}

function clearFiles() {
  pendingFiles = [];
  renderFileChips();
}
