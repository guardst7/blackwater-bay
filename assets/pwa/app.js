(() => {
  const release = document.querySelector('meta[name="blackwater-release"]')?.content;
  if (!release || !window.isSecureContext || !('serviceWorker' in navigator)) return;

  const sw = navigator.serviceWorker;
  const labels = document.querySelectorAll('[data-app-status]');
  const installButton = document.querySelector('[data-install-app]');
  let prompt;
  let registration;
  let controller = sw.controller;
  let activationRequested;
  let reloadPending = false;
  let lastCheck = 0;
  let checkPending = false;

  function status(text) {
    for (const label of labels) {
      if (label.textContent !== text) label.textContent = text;
      label.hidden = !text;
    }
  }

  function render() {
    const canUpdate = document.body.dataset.voyage !== 'playing';
    installButton.hidden = !prompt || !controller;
    if (reloadPending && canUpdate) {
      status('Opening the update…');
      location.reload();
      return;
    }
    if (registration?.waiting && controller) {
      status(canUpdate ? 'Applying update…' : 'Update ready. It will apply after this voyage.');
      if (canUpdate && activationRequested !== registration.waiting) {
        activationRequested = registration.waiting;
        activationRequested.postMessage('activate-update');
      }
      return;
    }
    status(controller ? (reloadPending ? 'Update ready. It will apply after this voyage.' : 'Ready to play offline.')
      : 'Preparing offline play…');
  }

  async function checkForUpdate(force = false) {
    if (!registration || !navigator.onLine || checkPending) return;
    if (!force && Date.now() - lastCheck < 5000) return;
    lastCheck = Date.now();
    checkPending = true;
    try {
      await registration.update();
      render();
    } catch {
      // The active offline release is usable while the update server is unreachable.
    } finally {
      checkPending = false;
    }
  }

  function watch(worker) {
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed' || worker.state === 'activated') render();
      if (worker.state === 'redundant' && !controller && !registration?.installing) {
        status('Reconnect to prepare offline play.');
      }
    });
  }

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    prompt = event;
    render();
  });
  window.addEventListener('appinstalled', () => {
    prompt = undefined;
    render();
  });
  installButton.addEventListener('click', async () => {
    const current = prompt;
    if (!current) return;
    prompt = undefined;
    render();
    try { await current.prompt(); } catch {}
  });
  sw.addEventListener('controllerchange', () => {
    if (controller && sw.controller && controller !== sw.controller) reloadPending = true;
    controller = sw.controller;
    render();
  });
  window.addEventListener('online', () => checkForUpdate(true));
  window.addEventListener('pageshow', () => checkForUpdate());
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) checkForUpdate();
  });
  setInterval(() => {
    if (!document.hidden) checkForUpdate();
  }, 15 * 60 * 1000);
  new MutationObserver(render).observe(document.body, { attributes: true, attributeFilter: ['data-voyage'] });

  render();
  sw.register('./service-worker.js', { updateViaCache: 'none' }).then(result => {
    registration = result;
    registration.addEventListener('updatefound', () => watch(registration.installing));
    watch(registration.installing);
    render();
    if (controller) checkForUpdate();
  }).catch(() => {
    if (!controller) status('Reconnect to prepare offline play.');
  });
})();
