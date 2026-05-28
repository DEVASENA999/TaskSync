// Self-contained HTML error page served when SSR catastrophically fails.
// MUST NOT import any app code — the same module-init failure that triggered
// this page could break any dependency it imports.

export function renderErrorPage(): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Something went wrong — TaskSync</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex" />
    <style>
      :root { color-scheme: light dark; }
      * { box-sizing: border-box; }
      html, body { margin: 0; padding: 0; }
      body {
        font: 15px/1.55 -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
        background: #f7f7f8;
        color: #18181b;
        min-height: 100vh;
        display: grid;
        place-items: center;
        padding: 1.5rem;
      }
      @media (prefers-color-scheme: dark) {
        body { background: #0a0a0a; color: #fafafa; }
        .card { background: #18181b; border-color: #27272a; }
        .secondary { background: transparent; color: #fafafa; border-color: #3f3f46; }
        .secondary:hover { background: #27272a; }
        .meta { color: #a1a1aa; }
        .countdown { color: #a1a1aa; }
        details summary { color: #a1a1aa; }
        pre { background: #0a0a0a; border-color: #27272a; color: #e4e4e7; }
      }
      .card {
        max-width: 30rem;
        width: 100%;
        background: #fff;
        border: 1px solid #e4e4e7;
        border-radius: 12px;
        padding: 2rem;
        box-shadow: 0 10px 30px -10px rgba(0,0,0,0.1);
      }
      .icon {
        width: 44px; height: 44px;
        border-radius: 999px;
        background: #fef2f2;
        color: #dc2626;
        display: grid; place-items: center;
        margin-bottom: 1rem;
        font-size: 22px;
      }
      h1 { font-size: 1.25rem; margin: 0 0 0.5rem; letter-spacing: -0.01em; }
      p { margin: 0 0 1rem; opacity: 0.85; }
      .meta { font-size: 0.8125rem; color: #71717a; margin: 0 0 1.25rem; }
      .actions { display: flex; gap: 0.5rem; flex-wrap: wrap; }
      a, button {
        padding: 0.55rem 1rem;
        border-radius: 8px;
        font: inherit;
        font-weight: 500;
        cursor: pointer;
        text-decoration: none;
        border: 1px solid transparent;
        transition: opacity 0.15s, background 0.15s;
      }
      .primary { background: #18181b; color: #fafafa; }
      .primary:hover { opacity: 0.9; }
      .secondary { background: #fff; color: #18181b; border-color: #e4e4e7; }
      .secondary:hover { background: #f4f4f5; }
      .countdown { font-size: 0.8125rem; color: #71717a; margin-top: 1rem; min-height: 1.2em; }
      details { margin-top: 1.25rem; font-size: 0.8125rem; }
      details summary { cursor: pointer; color: #71717a; }
      pre {
        margin-top: 0.5rem; padding: 0.75rem; border-radius: 6px;
        background: #f4f4f5; border: 1px solid #e4e4e7;
        font-size: 0.75rem; overflow: auto; max-height: 180px;
        white-space: pre-wrap; word-break: break-word;
      }
    </style>
  </head>
  <body>
    <div class="card" role="alert" aria-live="assertive">
      <div class="icon" aria-hidden="true">!</div>
      <h1>Something went wrong</h1>
      <p>We hit an unexpected error loading this page. We're retrying automatically — if it keeps failing, try refreshing or head back home.</p>
      <p class="meta" id="meta"></p>
      <div class="actions">
        <button class="primary" id="retry" type="button">Try again</button>
        <a class="secondary" href="/">Go home</a>
        <button class="secondary" id="cancel" type="button" hidden>Stop auto-retry</button>
      </div>
      <p class="countdown" id="countdown" aria-live="polite"></p>
      <details>
        <summary>Technical details</summary>
        <pre id="details">Path: <span id="path"></span>
Time: <span id="time"></span>
Status: 500 (SSR rendering failure)</pre>
      </details>
    </div>
    <script>
      (function () {
        try {
          var path = location.pathname + location.search;
          document.getElementById('path').textContent = path;
          document.getElementById('time').textContent = new Date().toISOString();
          document.getElementById('meta').textContent = 'Error code: 500 · ' + path;

          var KEY = '__tasksync_retry__';
          var raw = sessionStorage.getItem(KEY);
          var state = raw ? JSON.parse(raw) : { count: 0, path: path };
          if (state.path !== path) state = { count: 0, path: path };

          var retryBtn = document.getElementById('retry');
          var cancelBtn = document.getElementById('cancel');
          var countdownEl = document.getElementById('countdown');

          retryBtn.addEventListener('click', function () {
            state.count++;
            sessionStorage.setItem(KEY, JSON.stringify(state));
            location.reload();
          });

          // Exponential backoff: 3s, 6s, 12s, then stop after 3 auto-retries.
          var MAX_AUTO = 3;
          if (state.count < MAX_AUTO) {
            var delay = Math.pow(2, state.count) * 3;
            var remaining = delay;
            cancelBtn.hidden = false;
            var tick = function () {
              if (remaining <= 0) {
                state.count++;
                sessionStorage.setItem(KEY, JSON.stringify(state));
                location.reload();
                return;
              }
              countdownEl.textContent = 'Retrying automatically in ' + remaining + 's… (attempt ' + (state.count + 1) + ' of ' + MAX_AUTO + ')';
              remaining--;
            };
            tick();
            var timer = setInterval(tick, 1000);
            cancelBtn.addEventListener('click', function () {
              clearInterval(timer);
              cancelBtn.hidden = true;
              countdownEl.textContent = 'Auto-retry cancelled.';
              sessionStorage.setItem(KEY, JSON.stringify({ count: MAX_AUTO, path: path }));
            });
          } else {
            countdownEl.textContent = 'Auto-retry stopped after ' + MAX_AUTO + ' attempts. Use the buttons above to retry manually.';
          }
        } catch (e) { /* fail silent — page is still usable */ }
      })();
    </script>
  </body>
</html>`;
}
