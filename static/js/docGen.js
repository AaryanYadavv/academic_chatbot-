// ─── docGen.js — PDF & DOCX generation via Flask backend ───

async function triggerDocGen(type, content, title) {
  if (!content) content = lastBotText;
  if (!title)   title   = 'Academic Document';

  try {
    const res = await fetch(`/api/generate/${type}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, title })
    });

    if (!res.ok) {
      const err = await res.json();
      alert('Generation failed: ' + (err.error || 'Unknown error'));
      return;
    }

    // Trigger download
    const blob = await res.blob();
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    const ext  = type === 'pdf' ? 'pdf' : 'docx';
    const safe = title.substring(0, 40).replace(/\s+/g, '_').replace(/[^\w_]/g, '');
    a.href     = url;
    a.download = `AcadBot_${safe}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    Analytics.doc();

  } catch(e) {
    alert('Error generating document: ' + e.message);
  }
}
