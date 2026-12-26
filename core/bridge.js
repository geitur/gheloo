(function() {
  chrome.runtime.onMessage.addListener(function(msg) {
    if (msg && msg.type === 'apply_figure') {
      window.postMessage({ type: '__ghk_apply_figure', figure: msg.figure, gender: msg.gender }, '*');
    }
  });

  // MAIN world (core/update-toast.js) can't touch chrome.storage/getManifest directly,
  // so relay the update-check result background.js already computed.
  chrome.storage.local.get(['updateAvailable', 'latestVersion'], function(r) {
    window.postMessage({
      type: '__ghk_update_status',
      updateAvailable: !!r.updateAvailable,
      latestVersion: r.latestVersion || null,
      installedVersion: chrome.runtime.getManifest().version
    }, '*');
  });

  // Room Viewer's renderer bundle: MAIN world asks here, this relays to background.js
  // (the actual fetch+IndexedDB-cache logic lives there, not here — a content script's
  // fetch is bound by the page's CORS policy same as the page's own JS, so it can't reach
  // across GitHub's redirect to Azure blob storage; the background service worker's fetch
  // isn't restricted that way). See background.js's getRoomViewerBundle for why.
  window.addEventListener('message', function(e) {
    if (e.source !== window || !e.data || e.data.type !== '__ghk_rv_request_bundle') return;
    chrome.runtime.sendMessage({ type: 'get_room_viewer_bundle' }, function(response) {
      window.postMessage({ type: '__ghk_rv_bundle', ok: !!(response && response.ok), error: response && response.error, diag: response && response.diag }, '*');
    });
  });

  // Room Clone blueprints live in chrome.storage.local, not localStorage, so a room
  // captured on one hotel (e.g. habblet.city) is visible when applying on another
  // (e.g. leet.city) — localStorage is per-origin and can't cross that boundary, but
  // extension storage is shared across every content script of this extension on every
  // host. room-clone.js runs in the MAIN world (no chrome.* access), so it asks here and
  // this relays. reqId round-trips a single get/set so overlapping calls don't mix up.
  window.addEventListener('message', function(e) {
    if (e.source !== window || !e.data) return;
    if (e.data.type === '__ghk_rc_bp_get') {
      var reqId = e.data.reqId;
      chrome.storage.local.get(['__ghk_rc_blueprints'], function(r) {
        window.postMessage({ type: '__ghk_rc_bp_result', reqId: reqId, blueprints: (r && r.__ghk_rc_blueprints) || null }, '*');
      });
    } else if (e.data.type === '__ghk_rc_bp_set') {
      chrome.storage.local.set({ __ghk_rc_blueprints: e.data.blueprints || [] });
    }
  });
})();
