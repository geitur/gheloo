(function() {
  if (window.__ram_loaded) return;
  window.__ram_loaded = true;

  // RoomAd Mover — injects pixel/tile move buttons into Nitro's native infostand when a
  // room ad furni (ads_background etc.) is clicked, and nudges its image offsets.
  //
  // SetObjectData (OUT 3608) layout, from a real capture of the native ad dialog's save:
  //   {i:furniId}{i:stringCount}{s:key}{s:value}...
  // stringCount is the number of STRINGS (keys + values), not pairs — 5 pairs sent as 10.
  // Captured keys: imageUrl, offsetX, offsetY, offsetZ, name. All values are strings.
  // Every pair shown in the infostand is resent unchanged except the offsets, so
  // imageUrl/name/any other key survive a nudge.

  function _outId(name) {
    if (!window.PKT || !window.PKT.OUT) return null;
    for (const id in window.PKT.OUT) {
      if (window.shortName(window.PKT.OUT[id], 'OUT') === name) return parseInt(id);
    }
    return null;
  }

  function _esc(s) { return String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"'); }

  // ── State — the ad last nudged. _pairs keeps the original key order. ──
  let _furniId = null; // int, or null when nothing nudged yet
  let _pairs = null;   // [[key, value], ...], or null

  function _get(key) {
    if (!_pairs) return 0;
    const pair = _pairs.find(function(kv) { return kv[0] === key; });
    const n = pair ? parseInt(pair[1], 10) : NaN;
    return isNaN(n) ? 0 : n;
  }
  function _set(key, value) {
    const pair = _pairs.find(function(kv) { return kv[0] === key; });
    if (pair) pair[1] = String(value);
    else _pairs.push([key, String(value)]);
  }

  function _sendNow() {
    if (_furniId === null || !_pairs) return;
    const sodId = _outId('SetObjectData');
    if (sodId === null) { console.warn('[RoomAdMover] SetObjectData not found in PKT.'); return; }
    let body = '{i:' + _furniId + '}{i:' + (_pairs.length * 2) + '}';
    _pairs.forEach(function(kv) { body += '{s:"' + _esc(kv[0]) + '"}{s:"' + _esc(kv[1]) + '"}'; });
    window.sendPacket('OUT', sodId, body);
  }

  // Rapid button clicks — collapse that into at most one send per SEND_GAP_MS,
  // always ending on the latest values.
  const SEND_GAP_MS = 120;
  let _lastSend = 0;
  let _sendTimer = null;
  function _send() {
    const wait = _lastSend + SEND_GAP_MS - Date.now();
    if (wait <= 0) {
      _lastSend = Date.now();
      _sendNow();
    } else if (_sendTimer === null) {
      _sendTimer = setTimeout(function() {
        _sendTimer = null;
        _lastSend = Date.now();
        _sendNow();
      }, wait);
    }
  }

  function init() {
    // Keeps the native infostand's inputs showing what we just sent.
    function _syncStands() {
      document.querySelectorAll('.nitro-infostand [data-ram]').forEach(function(block) {
        if (_furniId === null || parseInt(block.dataset.id, 10) !== _furniId) return;
        _standRows(block.closest('.nitro-infostand')).forEach(function(row) {
          const pair = _pairs.find(function(kv) { return kv[0] === row.key; });
          if (pair && row.input.value !== pair[1]) _setInputValue(row.input, pair[1]);
        });
      });
    }

    // ── Native infostand controls ──
    // Clicking a room ad opens Nitro's own infostand, which lists the ad's map keys as
    // label + input rows. Inject move buttons styled with Nitro's own classes under them.
    // Appended as the LAST child of the rows' parent so React's insertBefore calls on its
    // own children never reference our node.
    const TILE_X = 32, TILE_Y = 16; // one iso tile step at zoom 64

    function _scanStands() {
      document.querySelectorAll('.nitro-infostand').forEach(function(stand) {
        const rows = _standRows(stand);
        const isAd = rows.some(function(row) { return row.key === 'offsetX'; });
        const block = stand.querySelector('[data-ram]');
        // React reuses the infostand node when another furni is clicked — drop our block if
        // the new selection isn't an ad.
        if (block && !isAd) { block.remove(); return; }
        if (block || !isAd) return;
        _injectBlock(stand, rows);
      });
    }

    function _injectBlock(stand, rows) {
      const btn = function(label, dx, dy, col, row, title) {
        return '<button type="button" class="btn btn-primary btn-sm d-flex align-items-center justify-content-center" data-dx="' + dx + '" data-dy="' + dy + '"' +
          ' title="' + title + '" style="grid-column:' + col + ';grid-row:' + row + ';padding:0;font-size:13px;line-height:1;min-width:0">' + label + '</button>';
      };
      // Centre cell of each 3x3 pad: a small dot so both pads read as a D-pad around a point.
      const dot = '<div style="grid-column:2;grid-row:2;align-self:center;justify-self:center;width:6px;height:6px;border-radius:50%;background:rgba(255,255,255,.35)"></div>';
      const grid = 'display:grid;grid-template-columns:repeat(3,26px);grid-template-rows:repeat(3,26px);gap:3px';
      const pad = function(title, buttons) {
        return '<div class="d-flex flex-column align-items-center gap-1" style="flex:1">' +
          '<div class="d-inline text-white small fw-bold goldfish">' + title + '</div>' +
          '<div style="' + grid + '">' + buttons + dot + '</div>' +
        '</div>';
      };
      const block = document.createElement('div');
      block.setAttribute('data-ram', '1');
      block.className = 'd-flex flex-column gap-1';
      block.innerHTML =
        '<hr class="m-0">' +
        '<div class="d-flex justify-content-center align-items-start gap-2 py-1">' +
          pad('Pixel',
            btn('&uarr;', 0, -1, 2, 1, 'Omhoog') +
            btn('&larr;', -1, 0, 1, 2, 'Links') +
            btn('&rarr;', 1, 0, 3, 2, 'Rechts') +
            btn('&darr;', 0, 1, 2, 3, 'Omlaag')) +
          '<div style="width:1px;align-self:stretch;background:rgba(255,255,255,.15)"></div>' +
          pad('Tegel',
            btn('&#8598;', -TILE_X, -TILE_Y, 1, 1, 'Tegel linksboven') +
            btn('&#8599;', TILE_X, -TILE_Y, 3, 1, 'Tegel rechtsboven') +
            btn('&#8601;', -TILE_X, TILE_Y, 1, 3, 'Tegel linksonder') +
            btn('&#8600;', TILE_X, TILE_Y, 3, 3, 'Tegel rechtsonder')) +
        '</div>' +
        '<div class="d-inline text-danger small" data-ram-err style="display:none"></div>';

      const id = _matchStandId(stand, rows);
      if (id !== null) block.dataset.id = id;

      block.addEventListener('click', function(e) {
        const b = e.target.closest('button[data-dx]');
        if (!b) return;
        e.preventDefault();
        e.stopPropagation();
        _standNudge(stand, block, parseInt(b.dataset.dx, 10), parseInt(b.dataset.dy, 10));
      });

      rows[rows.length - 1].input.parentElement.parentElement.appendChild(block);
    }

    function _standNudge(stand, block, dx, dy) {
      const errEl = block.querySelector('[data-ram-err]');
      const rows = _standRows(stand);
      // Re-matched every click — the infostand node may now show a different ad.
      const id = _matchStandId(stand, rows);
      if (id === null) {
        errEl.textContent = 'Kan deze achtergrond niet vinden in de kamer. Sla hem één keer op.';
        errEl.style.display = '';
        return;
      }
      errEl.style.display = 'none';
      block.dataset.id = id;
      // The inputs are the source of truth, same as the native save — any unsaved edits the
      // player typed there go out with the nudge.
      _furniId = id;
      _pairs = rows.map(function(row) { return [row.key, row.input.value]; });
      if (dx) _set('offsetX', _get('offsetX') + dx);
      if (dy) _set('offsetY', _get('offsetY') + dy);
      _syncStands();
      _send();
    }

    let _scanQueued = false;
    new MutationObserver(function() {
      if (_scanQueued) return;
      _scanQueued = true;
      requestAnimationFrame(function() { _scanQueued = false; _scanStands(); });
    }).observe(document.body, { childList: true, subtree: true });
    _scanStands();
  }

  // Infostand label + input rows: <div>key</div><input class="form-control">.
  function _standRows(stand) {
    const rows = [];
    if (!stand) return rows;
    stand.querySelectorAll('input.form-control').forEach(function(input) {
      const label = input.previousElementSibling;
      const key = label && label.textContent.trim();
      if (key) rows.push({ key: key, input: input });
    });
    return rows;
  }

  // React-controlled inputs ignore a plain .value write — go through the native setter and
  // fire 'input' so React's onChange updates its state (and the native save stays in sync).
  const _valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  function _setInputValue(input, value) {
    _valueSetter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  // The infostand never shows the furni id. Find it in window.Room.floorItems by imageUrl,
  // then narrow by the "Position X : n" / "Position Y : n" titles, then by current offsets.
  function _matchStandId(stand, rows) {
    const vals = {};
    rows.forEach(function(row) { vals[row.key] = row.input.value; });
    const all = Object.values((window.Room && window.Room.floorItems) || {});
    let items = all.filter(function(f) {
      return f.stuff && f.stuff.map && f.stuff.map.imageUrl === vals.imageUrl;
    });
    if (items.length === 1) return items[0].id;

    const pos = {};
    stand.querySelectorAll('[title^="Position "]').forEach(function(el) {
      const m = /^Position ([XYZ]) : (.+)$/.exec(el.title);
      if (m) pos[m[1]] = m[2];
    });
    const atPos = items.filter(function(f) { return String(f.x) === pos.X && String(f.y) === pos.Y; });
    if (atPos.length === 1) return atPos[0].id;
    if (atPos.length) items = atPos;

    const byOffset = items.filter(function(f) {
      return f.stuff.map.offsetX === vals.offsetX && f.stuff.map.offsetY === vals.offsetY;
    });
    return byOffset.length === 1 ? byOffset[0].id : null;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() { window.__ghk_ready(init); });
  } else {
    window.__ghk_ready(init);
  }
})();
