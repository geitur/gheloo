(function() {
  function buildNervousGamePanel() {
    const style = document.createElement('style');
    style.textContent = [
      '#__ng{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;font-size:12px}',
      '#__ng *{box-sizing:border-box}',
      '.__ng_card_outer{background:#12131A;border-radius:14px;box-shadow:0 12px 34px rgba(0,0,0,.55);overflow:hidden;color:#eceefb;display:flex;flex-direction:column}',
      '.__ng_hdr{display:flex;align-items:center;gap:8px;padding:12px 14px;background:#0A0B10;cursor:move}',
      '.__ng_eyebrow{font:700 9px/1 monospace;letter-spacing:1.5px;color:#6C7CFF;text-transform:uppercase}',
      '.__ng_title{font:600 13px system-ui;color:#eceefb;flex:1}',
      '.__ng_close{cursor:pointer;color:#5c5e6b;font-size:16px;line-height:1;padding:2px 6px}',
      '.__ng_close:hover{color:#eceefb}',
      '.__ng_label{font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:.6px;color:#5c5e6b;margin-bottom:4px}',
      '.__ng_input{width:100%;background:#1c1e2a;color:#eceefb;border:1px solid #23252f;border-radius:8px;font-size:11px;padding:6px 8px;outline:none}',
      '.__ng_input:focus{border-color:#6C7CFF}',
      '.__ng_card{background:#1c1e2a;border-radius:8px;padding:8px 12px}',
      '.__ng_sub{font-size:10px;color:#82849a;line-height:1.5}',
      '.__ng_btn{border:none;border-radius:8px;font-size:12px;font-weight:800;padding:10px;cursor:pointer;width:100%}',
      '.__ng_btn_secondary{background:#1c1e2a;color:#82849a;border:1px solid #23252f}',
      '.__ng_btn_secondary:hover{color:#eceefb}',
      '.__ng_btn_armed{background:#A6B0FF;color:#0A0B10}',
      '.__ng_btn_armed:hover{filter:brightness(1.08)}',
    ].join('');
    document.head.appendChild(style);

    const ng = document.createElement('div');
    ng.id = '__ng';
    ng.style.cssText = 'position:fixed;top:16px;right:16px;width:240px;z-index:1000;user-select:none;display:none';
    ng.innerHTML =
      '<div class="__ng_card_outer">' +
        '<div class="__ng_hdr" id="__ng_hdr">' +
          '<span class="__ng_eyebrow">Gheloo</span>' +
          '<span class="__ng_title">Nervous Game</span>' +
          '<span class="__ng_close" id="__ng_close">&times;</span>' +
        '</div>' +
        '<div style="padding:12px;display:flex;flex-direction:column;gap:10px">' +
          '<div class="__ng_card">' +
            '<div class="__ng_label">Koelkast</div>' +
            '<div id="__ng_fridge" class="__ng_sub">niet gevonden</div>' +
          '</div>' +
          '<div class="__ng_card">' +
            '<div class="__ng_label">Middelste kussen</div>' +
            '<div id="__ng_cushion" class="__ng_sub">niet gevonden</div>' +
            '<button id="__ng_pick" class="__ng_btn __ng_btn_secondary" style="margin-top:8px;padding:6px;font-size:11px">Kies kussen (klik)</button>' +
          '</div>' +
          '<div>' +
            '<div class="__ng_label">Wortel hand-item ID</div>' +
            '<input id="__ng_item" class="__ng_input" type="number" min="1">' +
          '</div>' +
          '<button id="__ng_delay" class="__ng_btn __ng_btn_secondary">Delay 500 ms: uit</button>' +
          '<button id="__ng_toggle" class="__ng_btn __ng_btn_secondary">Uit</button>' +
          '<div id="__ng_status" class="__ng_sub" style="min-height:15px"></div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(ng);

    window.__ghk_makeDraggable(ng, ng.querySelector('#__ng_hdr'), '__ghk_ng_pos', e => e.target.id === '__ng_close');
    ng.querySelector('#__ng_close').addEventListener('click', () => { ng.style.display = 'none'; });

    // ── NERVOUS GAME ── someone takes a carrot out of the fridge → run to the middle of
    // the field. Nobody has to be named: whoever gets the carrot hand item triggers it. The fridge hands out a hand item,
    // which arrives as a CarryObject packet {i:userIndex}{i:itemId} — on leet.city the
    // carrot is hand item 3 (e.g. {i:39}{i:3} = room index 39 carries a carrot). The
    // target is the middle cushion of the field; the room's middle tile is only a fallback.
    const LS_KEY = '__ghk_ng_cfg';
    const FRIDGE_RE = /koelkast|fridge|refrigerator|frigo|ijskast/i;
    const CUSHION_RE = /kussen|cushion|pillow|pouf|poef/i;
    const DELAY_MS = 500;
    const cfg = { enabled: false, itemId: 3, delay: false };
    try { Object.assign(cfg, JSON.parse(localStorage.getItem(LS_KEY) || '{}')); } catch (_) {}
    function _ngSave() { try { localStorage.setItem(LS_KEY, JSON.stringify(cfg)); } catch (_) {} }

    const _itemInput = ng.querySelector('#__ng_item');
    _itemInput.value = cfg.itemId;
    _itemInput.addEventListener('input', () => {
      const n = parseInt(_itemInput.value, 10);
      if (n > 0) { cfg.itemId = n; _ngSave(); }
    });
    // Hotel client hotkeys shouldn't fire while typing in this box.
    _itemInput.addEventListener('keydown', e => e.stopPropagation());

    function _ngSetStatus(msg) { ng.querySelector('#__ng_status').textContent = msg || ''; }

    function _ngSetUI() {
      const btn = ng.querySelector('#__ng_toggle');
      btn.textContent = cfg.enabled ? 'Aan — wacht op wortel' : 'Uit';
      btn.className = cfg.enabled ? '__ng_btn __ng_btn_armed' : '__ng_btn __ng_btn_secondary';
    }
    ng.querySelector('#__ng_toggle').addEventListener('click', () => {
      cfg.enabled = !cfg.enabled;
      _ngSave();
      _ngSetUI();
      _ngSetStatus('');
    });
    _ngSetUI();

    function _ngSetDelayUI() {
      const btn = ng.querySelector('#__ng_delay');
      btn.textContent = 'Delay ' + DELAY_MS + ' ms: ' + (cfg.delay ? 'aan' : 'uit');
      btn.className = cfg.delay ? '__ng_btn __ng_btn_armed' : '__ng_btn __ng_btn_secondary';
    }
    ng.querySelector('#__ng_delay').addEventListener('click', () => {
      cfg.delay = !cfg.delay;
      _ngSave();
      _ngSetDelayUI();
    });
    _ngSetDelayUI();

    // Fridge furni currently in the room. Room.floorItems entries carry furniName/classname
    // once FurniData has loaded (core/parsers.js) — match on either.
    function _ngFridges() {
      const items = (window.Room && window.Room.floorItems) || {};
      return Object.values(items).filter(f => FRIDGE_RE.test(f.furniName || '') || FRIDGE_RE.test(f.classname || ''));
    }
    // Middle cushion = the cushion closest to the centre of the bounding box of all
    // cushions in the room, so it works for any field shape (3x3, 5x5, a plus, …).
    function _ngAutoMiddleCushion() {
      const items = (window.Room && window.Room.floorItems) || {};
      const cushions = Object.values(items).filter(f => CUSHION_RE.test(f.furniName || '') || CUSHION_RE.test(f.classname || ''));
      if (!cushions.length) return null;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      cushions.forEach(f => {
        if (f.x < minX) minX = f.x; if (f.x > maxX) maxX = f.x;
        if (f.y < minY) minY = f.y; if (f.y > maxY) maxY = f.y;
      });
      const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
      let best = cushions[0], bestD = Infinity;
      cushions.forEach(f => {
        const d = (f.x - cx) * (f.x - cx) + (f.y - cy) * (f.y - cy);
        if (d < bestD) { bestD = d; best = f; }
      });
      return { x: best.x, y: best.y, count: cushions.length };
    }
    // Cushion the user clicked, if any — takes priority over the auto-detected middle one.
    // Held by furni id and resolved against floorItems each time, so it follows the cushion
    // if it gets moved. In-memory only: furni ids are per room, so it resets on room change.
    let _ngPickedId = null;
    let _ngPicking = false;

    function _ngMiddleCushion() {
      const picked = _ngPickedId !== null && window.Room && window.Room.floorItems && window.Room.floorItems[_ngPickedId];
      if (picked) return { x: picked.x, y: picked.y, manual: true };
      return _ngAutoMiddleCushion();
    }

    function _ngSetPickUI() {
      const btn = ng.querySelector('#__ng_pick');
      if (_ngPicking) { btn.textContent = 'Klik een kussen…'; btn.className = '__ng_btn __ng_btn_armed'; }
      else if (_ngPickedId !== null) { btn.textContent = 'Wis gekozen kussen'; btn.className = '__ng_btn __ng_btn_secondary'; }
      else { btn.textContent = 'Kies kussen (klik)'; btn.className = '__ng_btn __ng_btn_secondary'; }
      btn.style.marginTop = '8px'; btn.style.padding = '6px'; btn.style.fontSize = '11px';
    }
    ng.querySelector('#__ng_pick').addEventListener('click', () => {
      if (_ngPicking) { _ngPicking = false; }
      else if (_ngPickedId !== null) { _ngPickedId = null; }
      else { _ngPicking = true; }
      _ngSetPickUI();
      _ngRefreshFridgeUI();
    });

    // OUT 355 is the click/use-object packet (same one Bingo and Color Party listen to for
    // their "select" buttons); its first int is the clicked furni id.
    window.PacketStore.subscribe(function(p) {
      if (!_ngPicking || p.direction !== 'OUT' || p.header !== 355) return;
      try {
        const r = window.makeReader(p.raw); if (!r) return;
        const id = r.int();
        const f = window.Room && window.Room.floorItems && window.Room.floorItems[id];
        if (!f) { _ngSetStatus('Dat is geen vloer-furni die ik ken — klik een kussen.'); return; }
        _ngPickedId = id;
        _ngPicking = false;
        _ngSetPickUI();
        _ngRefreshFridgeUI();
        _ngSetStatus('Kussen gekozen: (' + f.x + ', ' + f.y + ')');
      } catch (_) {}
    });

    function _ngRefreshFridgeUI() {
      const f = _ngFridges();
      ng.querySelector('#__ng_fridge').textContent = f.length
        ? f.length + 'x gevonden (' + f[0].x + ', ' + f[0].y + ')'
        : 'niet gevonden';
      const c = _ngMiddleCushion();
      ng.querySelector('#__ng_cushion').textContent = c
        ? (c.manual ? '(' + c.x + ', ' + c.y + ') — zelf gekozen' : '(' + c.x + ', ' + c.y + ') van ' + c.count + ' kussens')
        : 'niet gevonden';
    }
    window.onPacket('Objects', _ngRefreshFridgeUI);
    window.onPacket('ObjectAdd', _ngRefreshFridgeUI);
    window.onPacket('ObjectRemove', _ngRefreshFridgeUI);
    window.onPacket('ObjectRemoveMultiple', _ngRefreshFridgeUI);

    // Middle of the room = the walkable tile closest to the centre of the floor plan's
    // bounding box, so an L-shaped or holey room still resolves to a tile you can stand on.
    // floorPlan is the FloorHeightMap string: '\r'-separated rows, 'x' = void.
    function _ngRoomMiddle() {
      const plan = window.Room && window.Room.floorPlan;
      if (!plan) return null;
      const rows = plan.split('\r');
      const tiles = [];
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (let y = 0; y < rows.length; y++) {
        for (let x = 0; x < rows[y].length; x++) {
          const c = rows[y][x];
          if (c === 'x' || c === 'X' || c === '\n') continue;
          tiles.push([x, y]);
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
      }
      if (!tiles.length) return null;
      const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
      let best = tiles[0], bestD = Infinity;
      for (const t of tiles) {
        const d = (t[0] - cx) * (t[0] - cx) + (t[1] - cy) * (t[1] - cy);
        if (d < bestD) { bestD = d; best = t; }
      }
      return { x: best[0], y: best[1] };
    }

    window.onPacket('CarryObject', p => {
      if (!cfg.enabled || !p.raw) return;
      const r = window.makeReader(p.raw); if (!r) return;
      let userIndex, itemId;
      try { userIndex = r.int(); itemId = r.int(); } catch (_) { return; }
      // Shown so a miss is diagnosable: if this line never appears, no CarryObject arrived;
      // if it appears with another item ID, the carrot ID in the panel is wrong.
      _ngSetStatus('CarryObject: speler ' + userIndex + ', item ' + itemId);
      if (itemId !== cfg.itemId) return;

      // The carrot alone is the trigger. Gating on the fridge (or on where the carrier
      // stands) silently blocked real rounds — the fridge/cushion cards are informational.
      const user = window.Room && window.Room.users && window.Room.users[userIndex];

      const cushion = _ngMiddleCushion();
      const mid = cushion || _ngRoomMiddle();
      if (!mid) { _ngSetStatus('Geen kussens of kamerplattegrond bekend — kan het midden niet bepalen.'); return; }
      // Same tick, three times, like Stoelendans: one MoveAvatar can get swallowed when
      // the server is busy with the round starting.
      const go = function() {
        window.Game.walkTo(mid.x, mid.y);
        window.Game.walkTo(mid.x, mid.y);
        window.Game.walkTo(mid.x, mid.y);
      };
      if (cfg.delay) setTimeout(go, DELAY_MS); else go();
      _ngSetStatus((user && user.name ? user.name : 'Iemand') + ' pakte een wortel → rennen naar ' + (cushion ? (cushion.manual ? 'gekozen kussen' : 'middelste kussen') : 'midden van de kamer') + ' (' + mid.x + ', ' + mid.y + ')');
    });

    window.onPacket('RoomReady', () => {
      _ngPickedId = null; _ngPicking = false; _ngSetPickUI();
      _ngSetStatus(''); _ngRefreshFridgeUI();
    });
    _ngSetPickUI();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function() { window.__ghk_ready(buildNervousGamePanel); }); else window.__ghk_ready(buildNervousGamePanel);
})();
