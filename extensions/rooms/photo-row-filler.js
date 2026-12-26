(function() {
  // Photo Row Filler — place every camera photo in your inventory along a wall in one
  // evenly-spaced horizontal row.
  //
  // How it works:
  //   1. You move a wall item to where the FIRST photo should go ("Capture START").
  //   2. "Plaats foto's" sends a PlaceObject for each inventory photo, stepped one photo-
  //      width along the wall.
  //
  // Why the math isn't just "add a fixed delta": a wall location ":w=W1,W2 l=L1,L2 dir"
  // splits into a coarse wall-tile part (W1,W2) and a fine pixel offset (L1,L2). The fine
  // offset has a limited range; once it would cross a tile boundary it must wrap and the
  // tile part changes. Adding a constant to L1 forever drives it out of range, the server
  // rejects it and drops the photo at a default spot (the "height jumps" bug). So we
  // convert the start position to a continuous world coordinate, step THAT by a constant,
  // and re-encode each photo — tile wrapping then happens correctly.
  //
  // The conversion comes straight from the client's own geometry (getOldLocation):
  //   dir "l" (left wall):  e.y = W2 + 0.5 - L1/S ,  L2 = K + (S - L1)/2
  //   dir "r" (right wall): e.x = W1 - 0.5 + L1/S ,  L2 = K + L1/2
  //   where S = roomScale/2 (default 32) and K is the constant wall height of the row.
  // The per-photo world step (STEP_W + STEP_L/S) was measured from two real adjacent
  // photos: 3,29 l 15,56 -> 3,27 l 2,62  (ΔW -2, ΔL1 13), and verified on a second pair.

  if (document.getElementById('__prf_panel')) return;

  var WALL_RE = /:w=(-?\d+),(-?\d+)\s+l=(-?\d+),(-?\d+)\s+([lr])/;

  var DEFAULT_SCALE = 64;   // room render scale; S = scale/2 is what the wall math uses
  // One photo's width along the wall, as the coarse/fine deltas of a touching pair:
  // ΔW2 -1, ΔL1 +3 (same as photo-library's proven WALL_STEP_RIGHT). In world-y that is
  // STEP_W + STEP_L/S = -1 - 3/32 = -1.09375 tiles. Derived from real touching placements.
  var STEP_W = -1;
  var STEP_L = -3;

  var _start = null;        // { w1, w2, l1, l2, dir }
  var _capturing = false;
  var _placing = false;
  var _abort = false;
  var panel = null;

  // ── helpers ────────────────────────────────────────────────────────────────
  function _outId(name) {
    if (!window.PKT || !window.PKT.OUT) return null;
    for (var id in window.PKT.OUT) {
      if (window.shortName(window.PKT.OUT[id], 'OUT') === name) return parseInt(id);
    }
    return null;
  }
  function _fmtWall(p) { return ':w=' + p.w1 + ',' + p.w2 + ' l=' + p.l1 + ',' + p.l2 + ' ' + p.dir; }
  function _sleep(ms) { return new Promise(function(r){ setTimeout(r, ms); }); }

  function _invGone(id) {
    var items = window.Inventory && window.Inventory.items;
    // Items are stored under their other id, so search for the placement id
    return !!items && !Object.keys(items).some(function(k) { return items[k].placementId === id; });
  }
  function _wallCount() {
    return Object.keys((window.Room && window.Room.wallItems) || {}).length;
  }
  // A placement is confirmed when the item leaves the inventory OR a new wall item appears
  // in the room (whichever fires first). Inventory removal can lag on some emulators, so the
  // room-side signal prevents a false "not placed" that would make the next photo overlap.
  async function _confirmPlaced(id, beforeWall, ms) {
    var deadline = Date.now() + ms;
    while (Date.now() < deadline) {
      if (_invGone(id) || _wallCount() > beforeWall) return true;
      await _sleep(100);
    }
    return false;
  }
  function _setStatus(msg) { var el = panel && panel.querySelector('#__prf_status'); if (el) el.textContent = msg; }

  function _extractWall(p) {
    if (!p.raw || !window.__hbl_decode) return null;
    var tokens = window.__hbl_decode(p.raw);
    for (var i = 0; i < tokens.length; i++) {
      if (tokens[i].t !== 's') continue;
      var m = WALL_RE.exec(tokens[i].v);
      if (m) return { w1:+m[1], w2:+m[2], l1:+m[3], l2:+m[4], dir:m[5] };
    }
    return null;
  }

  // ── wall <-> world geometry (from the client's getOldLocation) ──────────────
  // Decode the start wall coords into: the continuous horizontal coordinate H, the
  // constant row-height term K, the unchanging tile index, and the direction.
  function _decodeStart(st, S) {
    if (st.dir === 'r') {
      return { dir:'r', fixed:st.w2, H: st.w1 - 0.5 + st.l1 / S, K: st.l2 - st.l1 / 2 };
    }
    return { dir:'l', fixed:st.w1, H: st.w2 + 0.5 - st.l1 / S, K: st.l2 - (S - st.l1) / 2 };
  }
  // Re-encode a continuous horizontal coordinate H back into wall coords. Tile part and
  // fine offset fall out of floor/modulo, so they wrap correctly across tile boundaries.
  function _encode(base, H, S) {
    if (base.dir === 'r') {
      var i = Math.floor(H + 0.5);
      var n = Math.round(S * (H - i + 0.5));          // 0..S
      return { w1:i, w2:base.fixed, l1:n, l2:Math.floor(base.K + n / 2), dir:'r' };
    }
    var s = Math.floor(H + 0.5);
    var n2 = Math.round(S * (0.5 - (H - s)));          // 0..S
    return { w1:base.fixed, w2:s, l1:n2, l2:Math.floor(base.K + (S - n2) / 2), dir:'l' };
  }

  // ── inventory photos ─────────────────────────────────────────────────────
  function _stuffStrings(stuff) {
    var out = [];
    if (!stuff || !stuff.data) return out;
    var d = stuff.data;
    if (typeof d.state === 'string') out.push(d.state);
    if (Array.isArray(d.array)) d.array.forEach(function(v){ if (typeof v === 'string') out.push(v); });
    Object.keys(d).forEach(function(k){ if (typeof d[k] === 'string') out.push(d[k]); });
    return out;
  }
  function _isPhoto(item) {
    if (!item || item.type !== 'I') return false;
    return _stuffStrings(item.stuff).some(function(s){ return s.indexOf('leet-camera') >= 0; });
  }
  function _photoTs(item) {
    var ss = _stuffStrings(item.stuff);
    for (var i = 0; i < ss.length; i++) {
      if (ss[i].indexOf('leet-camera') < 0) continue;
      try { var j = JSON.parse(ss[i]); if (j && typeof j.t === 'number') return j.t; } catch (_) {}
    }
    return null;
  }
  function _inventoryPhotos(order) {
    var items = (window.Inventory && window.Inventory.items) || {};
    var out = [];
    Object.keys(items).forEach(function(k){ if (_isPhoto(items[k])) out.push(items[k]); });
    order = order || 'time';
    out.sort(function(a, b) {
      if (order === 'time' || order === 'timedesc') {
        var ta = _photoTs(a), tb = _photoTs(b);
        if (ta == null) ta = a.placementId; if (tb == null) tb = b.placementId;
        return order === 'timedesc' ? tb - ta : ta - tb;
      }
      return order === 'iddesc' ? b.placementId - a.placementId : a.placementId - b.placementId;
    });
    return out;
  }

  // ── capture ──────────────────────────────────────────────────────────────
  function _onWallPacket(p) {
    if (!_capturing) return;
    var w = _extractWall(p);
    if (!w) return;
    _start = w;
    _capturing = false;
    _setStatus('START vastgelegd: ' + _fmtWall(w));
    _render();
  }
  window.onPacket('PlaceObject', _onWallPacket);
  window.onPacket('MoveWallItem', _onWallPacket); // may not exist on every hotel — harmless

  // ── place ──────────────────────────────────────────────────────────────────
  function _readStart() {
    function num(id) { var el = panel.querySelector(id); return el ? parseInt(el.value, 10) : NaN; }
    var dir = (panel.querySelector('#__prf_dir').value || 'l').trim().toLowerCase();
    var st = { w1:num('#__prf_w1'), w2:num('#__prf_w2'), l1:num('#__prf_l1'), l2:num('#__prf_l2'), dir:(dir === 'r' ? 'r' : 'l') };
    if ([st.w1, st.w2, st.l1, st.l2].some(function(v){ return isNaN(v); })) return null;
    return st;
  }

  async function _placeAll() {
    if (_placing) return;
    var st = _readStart();
    if (!st) { _setStatus('Capture eerst de START-positie.'); return; }

    var scale = parseInt(panel.querySelector('#__prf_scale').value, 10) || DEFAULT_SCALE;
    var S = scale / 2;
    var flip = panel.querySelector('#__prf_flip').checked ? -1 : 1;
    // Signed world step along the wall per photo (one photo width), measured from two
    // real adjacent photos.
    var step = (STEP_W + STEP_L / S) * flip;

    var placeId = _outId('PlaceObject');
    if (placeId === null) { _setStatus('PlaceObject niet gevonden in PKT — game verbonden?'); return; }

    var reqInv = _outId('RequestFurniInventory');
    if (reqInv !== null && (!window.Inventory || !window.Inventory.loaded)) {
      window.sendPacket('OUT', reqInv, '');
      _setStatus('Inventory opvragen...');
      for (var t = 0; t < 6000 && !(window.Inventory && window.Inventory.loaded); t += 200) await _sleep(200);
    }

    var orderEl = panel.querySelector('#__prf_order');
    var photos = _inventoryPhotos(orderEl && orderEl.value);
    if (!photos.length) { _setStatus('Geen foto\'s in inventory gevonden.'); return; }

    var base = _decodeStart(st, S);
    var gap = Math.max(0, parseInt(panel.querySelector('#__prf_gap').value, 10) || 0);

    _placing = true; _abort = false;
    panel.querySelector('#__prf_stop').style.display = 'inline-block';
    var slot = 0, done = 0, failed = 0;
    for (var i = 0; i < photos.length; i++) {
      if (_abort) break;
      var ph = photos[i], ok = false, pos = null;
      // Position advances only on a confirmed placement, so placed photos stay contiguous
      // even if the server drops some sends. Before each (re)send we check the item is still
      // in the inventory — if it's already gone it was placed, so we never send it twice
      // (which would stack a second copy on the same slot).
      for (var tr = 0; tr < 4 && !ok && !_abort; tr++) {
        if (_invGone(ph.placementId)) { ok = true; break; }
        var beforeWall = _wallCount();
        pos = _encode(base, base.H + step * slot, S);
        window.sendPacket('OUT', placeId, '{s:"' + ph.placementId + ' ' + _fmtWall(pos) + '"}');
        _setStatus('(' + (done + 1) + '/' + photos.length + ')' + (tr ? ' retry ' + tr : '') + ' ' + _fmtWall(pos));
        ok = await _confirmPlaced(ph.placementId, beforeWall, 2500);
        if (!ok) await _sleep(250);
      }
      if (ok) { slot++; done++; if (gap) await _sleep(gap); }
      else { failed++; }
    }
    if (_abort) _setStatus('Gestopt — ' + done + ' geplaatst.');
    else _setStatus('Klaar — ' + done + ' geplaatst' + (failed ? ', ' + failed + ' mislukt' : '') + '.');
    _placing = false;
    panel.querySelector('#__prf_stop').style.display = 'none';
  }

  // ── UI ───────────────────────────────────────────────────────────────────
  function injectStyle() {
    var s = document.createElement('style');
    s.textContent = [
      '#__prf_panel{position:fixed;top:8px;right:16px;width:330px;z-index:1000;user-select:none;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;font-size:12px}',
      '#__prf_panel *{box-sizing:border-box}',
      '.__prf_card{display:flex;flex-direction:column;background:#12131A;border-radius:14px;box-shadow:0 12px 34px rgba(0,0,0,.55);overflow:hidden;color:#eceefb}',
      '.__prf_hdr{display:flex;align-items:center;gap:8px;padding:12px 14px;background:#0A0B10;cursor:move}',
      '.__prf_eyebrow{font:700 9px/1 monospace;letter-spacing:1.5px;color:#6C7CFF;text-transform:uppercase}',
      '.__prf_title{font:600 13px system-ui;flex:1}',
      '.__prf_close{cursor:pointer;color:#5c5e6b;font-size:16px;line-height:1;padding:2px 6px}',
      '.__prf_close:hover{color:#eceefb}',
      '.__prf_body{padding:14px;display:flex;flex-direction:column;gap:10px}',
      '.__prf_row{display:flex;gap:6px;align-items:center}',
      '.__prf_lbl{font:700 9px/1 monospace;letter-spacing:1px;color:#5c5e6b;text-transform:uppercase}',
      '.__prf_btn{border:none;border-radius:8px;font-size:11px;font-weight:600;padding:7px 10px;cursor:pointer}',
      '.__prf_btn.sec{background:#1c1e2a;color:#eceefb;border:1px solid #23252f}',
      '.__prf_btn.sec:hover{background:rgba(255,255,255,.06)}',
      '.__prf_btn.pri{background:#A6B0FF;color:#0A0B10}',
      '.__prf_btn.pri:hover{filter:brightness(1.08)}',
      '.__prf_btn.dng{background:transparent;color:#e5566f;border:1px solid #3a232a}',
      '.__prf_in{width:48px;background:#0A0B10;border:1px solid #23252f;border-radius:6px;color:#eceefb;padding:5px 6px;font-size:12px;text-align:center}',
      '.__prf_in.dir{width:34px}',
      '.__prf_grp{border:1px solid #23252f;border-radius:10px;padding:9px;display:flex;flex-direction:column;gap:7px;background:#171925}',
      '.__prf_status{font-size:10px;color:#82849a;word-break:break-all;min-height:13px}',
      '.__prf_sel{flex:1;background:#0A0B10;border:1px solid #23252f;border-radius:6px;color:#eceefb;padding:5px 6px;font-size:11px}',
      '.__prf_chk{display:flex;align-items:center;gap:5px;font-size:11px;color:#82849a;cursor:pointer}'
    ].join('');
    document.head.appendChild(s);
  }

  function buildPanel() {
    injectStyle();
    panel = document.createElement('div');
    panel.id = '__prf_panel';
    panel.innerHTML =
      '<div class="__prf_card">' +
        '<div class="__prf_hdr" id="__prf_hdr">' +
          '<span class="__prf_eyebrow">Gheloo</span>' +
          '<span class="__prf_title">Photo Row Filler</span>' +
          '<span class="__prf_close" id="__prf_close">&times;</span>' +
        '</div>' +
        '<div class="__prf_body">' +
          '<div class="__prf_grp">' +
            '<span class="__prf_lbl">1 · Startpositie</span>' +
            '<button class="__prf_btn sec" id="__prf_cap">Capture START (verplaats wand-meubel)</button>' +
            '<div class="__prf_row">' +
              '<span class="__prf_lbl" style="width:16px">w</span>' +
              '<input class="__prf_in" id="__prf_w1"><input class="__prf_in" id="__prf_w2">' +
              '<span class="__prf_lbl">l</span>' +
              '<input class="__prf_in" id="__prf_l1"><input class="__prf_in" id="__prf_l2">' +
              '<input class="__prf_in dir" id="__prf_dir" value="l">' +
            '</div>' +
          '</div>' +
          '<div class="__prf_row">' +
            '<label class="__prf_chk"><input type="checkbox" id="__prf_flip"> andere kant op</label>' +
            '<span class="grow" style="flex:1"></span>' +
            '<span class="__prf_lbl">scale</span><input class="__prf_in" id="__prf_scale" value="64">' +
          '</div>' +
          '<div class="__prf_row">' +
            '<span class="__prf_lbl">Volgorde</span>' +
            '<select class="__prf_sel" id="__prf_order">' +
              '<option value="time">Opnametijd (oud→nieuw)</option>' +
              '<option value="timedesc">Opnametijd (nieuw→oud)</option>' +
              '<option value="idasc">Inventory (oud→nieuw)</option>' +
              '<option value="iddesc">Inventory (nieuw→oud)</option>' +
            '</select>' +
          '</div>' +
          '<div class="__prf_row">' +
            '<span class="__prf_lbl" style="flex:1">Foto\'s: <b id="__prf_count">?</b></span>' +
            '<button class="__prf_btn sec" id="__prf_recount" style="font-size:10px;padding:4px 7px">Tellen</button>' +
            '<span class="__prf_lbl">gap</span><input class="__prf_in" id="__prf_gap" value="250">' +
          '</div>' +
          '<div class="__prf_row">' +
            '<button class="__prf_btn pri" id="__prf_go" style="flex:1">Plaats alle foto\'s</button>' +
            '<button class="__prf_btn dng" id="__prf_stop" style="display:none">Stop</button>' +
          '</div>' +
          '<div class="__prf_status" id="__prf_status">Verplaats een wand-meubel naar de startplek en klik Capture START.</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(panel);
    panel.style.display = 'none';   // hidden until opened; showPanelById clears this inline style

    window.__ghk_makeDraggable(panel, panel.querySelector('#__prf_hdr'), '__ghk_prf_pos', function(e) {
      return e.target.id === '__prf_close';
    });
    panel.querySelector('#__prf_close').addEventListener('click', function(){ panel.style.display = 'none'; });

    panel.querySelector('#__prf_cap').addEventListener('click', function() {
      _capturing = true; _setStatus('Armed — verplaats nu het wand-meubel naar de STARTplek...');
    });
    panel.querySelector('#__prf_recount').addEventListener('click', function() {
      var reqInv = _outId('RequestFurniInventory');
      if (reqInv !== null) window.sendPacket('OUT', reqInv, '');
      setTimeout(function(){ panel.querySelector('#__prf_count').textContent = _inventoryPhotos('time').length; }, 600);
    });
    panel.querySelector('#__prf_go').addEventListener('click', _placeAll);
    panel.querySelector('#__prf_stop').addEventListener('click', function(){ _abort = true; });

    _render();
  }

  function _render() {
    if (!panel || !_start) return;
    panel.querySelector('#__prf_w1').value = _start.w1;
    panel.querySelector('#__prf_w2').value = _start.w2;
    panel.querySelector('#__prf_l1').value = _start.l1;
    panel.querySelector('#__prf_l2').value = _start.l2;
    panel.querySelector('#__prf_dir').value = _start.dir;
  }

  function init() { buildPanel(); }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() { window.__ghk_ready(init); });
  } else {
    window.__ghk_ready(init);
  }
})();
