// ─── analytics.js — Session analytics tracker ───

const Analytics = (() => {
  let stats = { queries: 0, files: 0, docs: 0 };

  function update() {
    document.getElementById('a-queries').textContent = stats.queries;
    document.getElementById('a-files').textContent   = stats.files;
    document.getElementById('a-docs').textContent    = stats.docs;
  }

  return {
    query()      { stats.queries++;      update(); },
    files(n = 1) { stats.files += n;     update(); },
    doc()        { stats.docs++;         update(); },
    reset()      { stats = { queries: 0, files: 0, docs: 0 }; update(); },
    get()        { return { ...stats }; }
  };
})();
