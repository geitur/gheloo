(function() {
  // Direction-split parsers: PacketParsers.IN.Chat / PacketParsers.OUT.Chat
  window.PacketParsers = { IN: {}, OUT: {} };

  // --- Incoming ---

  // Chat / Shout / Whisper share layout per G-Rust: userIndex, text, gesture, styleId, [links], trackingId
  function parseChatLike(raw) {
    const r = window.makeReader(raw); if (!r) return null;
    return { userIndex: r.int(), text: r.str(), gesture: r.int(), styleId: r.int() };
  }
  window.PacketParsers.IN.Chat    = parseChatLike;
  window.PacketParsers.IN.Shout   = parseChatLike;
  window.PacketParsers.IN.Whisper = parseChatLike;

  // UserUpdate: count, then per entity: index, x, y, z(str), headDir, bodyDir, action. One packet
  // often carries several entities: `updates` has them all, the top-level fields are the first one.
  window.PacketParsers.IN.UserUpdate = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    const count   = r.int();
    const updates = [];
    for (let i = 0; i < count; i++) {
      updates.push({
        index: r.int(), x: r.int(), y: r.int(), z: parseFloat(r.str()),
        headDir: r.int(), bodyDir: r.int(), action: r.str(),
      });
    }
    return Object.assign({ count }, updates[0], { updates });
  };

  // UserChange: index, figure, gender, motto, achievementScore, then banner/frame/trail/aura/colour
  window.PacketParsers.IN.UserChange = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    const index  = r.int();
    const figure = r.str();
    const gender = r.str();
    const motto  = r.str();
    const achievementScore = r.int();
    return { index, figure, gender, motto, achievementScore };
  };

  // ExtendedProfile: id, name, figure, motto, then unmapped fields (join date text,
  // achievement/friend counts, etc.) — only pulling what's needed to log a viewed profile.
  window.PacketParsers.IN.ExtendedProfile = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    const id     = r.int();
    const name   = r.str();
    const figure = r.str();
    const motto  = r.str();
    return { id, name, figure, motto };
  };

  // GuildMembers: groupId, title, roomId, badge, totalMembers, count, then per member
  // rank, id, name, figure, joinDate; then admin, pageSize, pageIndex, level, query.
  window.PacketParsers.IN.GuildMembers = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    try {
      const groupId      = r.int();
      const groupName    = r.str();
      const roomId       = r.int();
      const badge        = r.str();
      const totalMembers = r.int();
      const count        = r.int();
      const members = [];
      for (let i = 0; i < count; i++) {
        const rank     = r.int();
        const id       = r.int();
        const name     = r.str();
        const figure   = r.str();
        const joinDate = r.str();
        members.push({ id, name, figure, joinDate, rank });
      }
      const isAdmin = r.bool(), pageSize = r.int(), pageIndex = r.int(), level = r.int(), query = r.str();
      return { groupId, groupName, roomId, badge, totalMembers, members, isAdmin, pageSize, pageIndex, level, query };
    } catch (e) { return null; }
  };

  // RelationshipStatusInfo: subjectId, then per category {type, friendCount, id, name, figure}.
  // friendCount is only a number to show: every category carries exactly ONE (random) friend.
  window.PacketParsers.IN.RelationshipStatusInfo = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    try {
      const subjectId = r.int();
      const categoryCount = r.int();
      const users = [];
      for (let c = 0; c < categoryCount; c++) {
        const categoryId  = r.int();
        const friendCount = r.int();
        const id     = r.int();
        const name   = r.str();
        const figure = r.str();
        if (id > 0 && name) users.push({ id, name, figure, categoryId, friendCount });
      }
      return { subjectId, users };
    } catch (e) { return null; }
  };

  // Dance: userIndex, danceId
  window.PacketParsers.IN.Dance = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    return { userIndex: r.int(), danceId: r.int() };
  };

  // Expression (wave/laugh/etc): userIndex, expressionId
  window.PacketParsers.IN.Expression = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    return { userIndex: r.int(), expressionId: r.int() };
  };

  // UserTyping: userIndex, isTyping
  window.PacketParsers.IN.UserTyping = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    return { userIndex: r.int(), isTyping: r.int() === 1 }; // int, not bool (client's own parser)
  };

  // RoomReady: roomType(str), roomId(int)
  window.PacketParsers.IN.RoomReady = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    return { roomType: r.str(), roomId: r.int() };
  };

  function parseHNavigatorRoom(r) {
    const room = {
      flatId: r.int(), roomName: r.str(), ownerId: r.int(), ownerName: r.str(),
      doorMode: r.int(), userCount: r.int(), maxUserCount: r.int(), description: r.str(),
      tradeMode: r.int(), score: r.int(), ranking: r.int(), categoryId: r.int(), tags: [],
    };
    const tagCount = r.int();
    for (let i = 0; i < tagCount; i++) room.tags.push(r.str());
    const flags = r.int();
    if (flags & 1) room.officialRoomPicRef = r.str();
    if (flags & 2) { room.groupId = r.int(); room.groupName = r.str(); room.groupBadge = r.str(); }
    if (flags & 4) { room.adName = r.str(); room.adDescription = r.str(); room.adExpiresIn = r.int(); }
    room.showOwner = !!(flags & 8);
    room.allowPets = !!(flags & 16);
    return room;
  }

  // GetGuestRoomResult: entered, room, forward, staffPick, isGroupMember, allMuted, mute/kick/ban
  // settings, canMute, chat settings
  window.PacketParsers.IN.GetGuestRoomResult = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    try {
      const entered = r.bool();
      const room = parseHNavigatorRoom(r);
      const res = { entered, room };
      try {
        res.roomForward   = r.bool();
        res.staffPick     = r.bool();
        res.isGroupMember = r.bool();
        res.allMuted      = r.bool();
        res.moderation    = { whoCanMute: r.int(), whoCanKick: r.int(), whoCanBan: r.int() };
        res.canMute       = r.bool();
        res.chat          = { mode: r.int(), weight: r.int(), speed: r.int(), distance: r.int(), protection: r.int() };
      } catch(_) { /* the room itself is what matters */ }
      return res;
    } catch(e) { return null; }
  };

  // NavigatorSearchResultBlocks: searchCode, data, blockCount, then per block:
  // code, data, action, closed, viewMode, roomCount, rooms[]
  window.PacketParsers.IN.NavigatorSearchResultBlocks = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    try {
      const searchCode = r.str();
      const data       = r.str();
      const blockCount = r.int();
      const blocks = [];
      for (let b = 0; b < blockCount; b++) {
        const block = { searchCode: r.str(), data: r.str(), action: r.int(), closed: r.bool(), viewMode: r.int(), rooms: [] };
        const roomCount = r.int();
        for (let i = 0; i < roomCount; i++) block.rooms.push(parseHNavigatorRoom(r));
        blocks.push(block);
      }
      return { searchCode, data, blockCount, blocks };
    } catch(e) { return null; }
  };

  // UserObject (IN 2725): own user data sent on login
  window.PacketParsers.IN.UserObject = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    try {
      const id     = r.int();
      const name   = r.str();
      const figure = r.str();
      const sex    = r.str();
      const motto  = r.str();
      return { id, name, figure, sex, motto };
    } catch(e) { return null; }
  };

  // --- Outgoing ---

  // Chat OUT: {s:"text"}{i:bubbleStyle}
  window.PacketParsers.OUT.Chat = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    return { text: r.str(), bubbleStyle: r.int() };
  };

  // Shout OUT: same as Chat OUT
  window.PacketParsers.OUT.Shout = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    return { text: r.str(), bubbleStyle: r.int() };
  };

  // Whisper OUT: {s:"recipientName text"}{i:bubbleStyle} — name and text share one string
  window.PacketParsers.OUT.Whisper = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    const m = /^(\S*)\s?([\s\S]*)$/.exec(r.str());
    return { recipient: m[1], text: m[2], bubbleStyle: r.int() };
  };

  // MoveAvatar OUT: {i:x}{i:y}
  window.PacketParsers.OUT.MoveAvatar = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    return { x: r.int(), y: r.int() };
  };

  // Dance OUT: {i:danceId}
  window.PacketParsers.OUT.Dance = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    return { danceId: r.int() };
  };

  // UpdateFigureData OUT: {s:"gender"}{s:"figureString"}
  window.PacketParsers.OUT.UpdateFigureData = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    return { gender: r.str(), figure: r.str() };
  };

  // Parses the body of an item's stuff data. `type` is the low byte of dataTypeRaw; the unique
  // flag (dataTypeRaw & 0x100) is handled by the caller, NOT here.
  function parseItemData(r, type) {
    const category = type;
    switch (type) {
      case 0: return { category, state: r.str() };
      case 1: {
        const c=r.int(); const m={}; for(let j=0;j<c;j++){const k=r.str();m[k]=r.str();}
        return m.state === undefined ? { category, map:m } : { category, map:m, state:m.state };
      }
      case 2: { const c=r.int(); const a=[]; for(let j=0;j<c;j++) a.push(r.str()); return { category, array:a }; }
      case 3: return { category, state: r.str(), result: r.int() }; // vote counter
      case 4: return { category }; // empty: nothing on the wire
      case 5: { const c=r.int(); const a=[]; for(let j=0;j<c;j++) a.push(r.int()); return { category, intArray:a }; }
      case 6: {
        // Scorebord: titel en instellingen zijn nodig om het bord te openen (OUT 417, zie lm-bridge.js)
        const state=r.str(); const highscore={title:r.str(),varId:r.int(),col1:r.str(),col2:r.str(),i1:r.int(),i2:r.int()};
        const ec=r.int(); const scores=[];
        for(let j=0;j<ec;j++){const pts=r.long();const nc=r.int();const users=[];for(let k=0;k<nc;k++) users.push(r.str());scores.push({pts,users});}
        return { category, state, scores, highscore };
      }
      case 7: { const state=r.str(); const hits=r.int(); const target=r.int(); return { category, crackableState:state, hits, target }; }
      default: return { category };
    }
  }

  // Reads dataTypeRaw + body + the optional unique edition pair
  function parseStuff(r) {
    const dataTypeRaw = r.int();
    const stuff = parseItemData(r, dataTypeRaw & 0xFF);
    if (dataTypeRaw & 0x100) { stuff.uniqueSerial = r.int(); stuff.uniqueSerialSize = r.int(); }
    return stuff;
  }

  // Inverse of parseStuff: rebuilds the {i:..}{s:".."} expression, so a hidden item can be put
  // back (or a preview shown) with its real contents. Also takes inventory stuff ({category, data}).
  window.stuffToExpr = function(stuff) {
    const q = v => '{s:"' + String(v == null ? '' : v).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"}';
    const n = v => '{i:' + (parseInt(v, 10) || 0) + '}';
    const list = (a, f) => n(a.length) + a.map(f).join('');
    const src = stuff || {}, d = src.data || src;
    let cat = src.category || 0, body;
    if (cat === 1 && d.map) body = list(Object.keys(d.map), k => q(k) + q(d.map[k]));
    else if (cat === 2 && d.array) body = list(d.array, q);
    else if (cat === 3) body = q(d.state) + n(d.result);
    else if (cat === 4) body = '';
    else if (cat === 5 && d.intArray) body = list(d.intArray, n);
    else if (cat === 6 && d.highscore) {
      const h = d.highscore;
      body = q(d.state) + q(h.title) + n(h.varId) + q(h.col1) + q(h.col2) + n(h.i1) + n(h.i2)
        + list(d.scores || [], e => '{l:' + e.pts + '}' + list(e.users, q));
    }
    else if (cat === 7) body = q(d.crackableState) + n(d.hits) + n(d.target);
    else { cat = 0; body = q(d.state == null ? '0' : d.state); }
    const unique = src.uniqueSerial !== undefined;
    return n(unique ? cat | 0x100 : cat) + body + (unique ? n(src.uniqueSerial) + n(src.uniqueSerialSize) : '');
  };

  function parseHEntity(r) {
    const id            = r.int();
    const name          = r.str();
    const motto         = r.str();
    const figure        = r.str();
    // Added by Leet updates on 2026-12-18 and ~12-21: banner, frame, trail and aura ids (0 when
    // none) and the profile card colour ("#rrggbb" or ""). Order per the 2026-12-26 client.
    // Without these every later field shifts, and every user after the first is garbage.
    const banner        = r.int();
    const frame         = r.int();
    const trail         = r.int();
    const aura          = r.int();
    const profileColor  = r.str();
    const index         = r.int();
    const x             = r.int();
    const y             = r.int();
    const z             = Number(r.str().replace(',', '.'));
    const bodyDirection = r.int();
    const entityType    = r.int();

    let type = entityType;
    let gender = '', groupId = 0, groupStatus = 0, favoriteGroup = '', swimFigure = '', achievementScore = 0, isModerator = false;
    let botType = null, petType = null;
    let isUser = false, isBot = false, isPet = false;

    if (entityType === 1) {       // Human user
      isUser           = true;
      gender           = r.str();
      groupId          = r.int();
      groupStatus      = r.int();
      favoriteGroup    = r.str();  // groupName
      swimFigure       = r.str();
      achievementScore = r.int();
      isModerator      = r.bool();
    } else if (entityType === 2) { // Pet
      isPet   = true;
      type    = 4;
      petType = r.int();           // subType
      r.int();                     // ownerId
      r.str();                     // ownerName
      r.int();                     // rarityLevel
      // hasSaddle, isRiding, canBreed, canHarvest, canRevive, hasBreedingPermission
      for (let b = 0; b < 6; b++) r.bool();
      r.int();                     // level
      r.str();                     // posture
      r.bool();                    // isTransformed
    } else if (entityType === 3) { // Public bot — no extra fields
      isBot = true;
      type  = 2;
    } else if (entityType === 4) { // Rentable bot
      isBot = true;
      type  = 2;
      gender  = r.str();
      r.int();                     // ownerId
      r.str();                     // ownerName
      botType = r.int();           // number of skills, each a short
      for (let k = 0; k < botType; k++) r.short();
    }

    return { id, index, name, motto, figure, frame, banner, trail, aura, profileColor, x, y, z, bodyDirection, type, entityType, gender, groupId, groupStatus, favoriteGroup, swimFigure, achievementScore, isModerator, botType, petType, isUser, isBot, isPet };
  }

  // Users (IN): count then HEntity[]
  window.PacketParsers.IN.Users = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    const count = r.int();
    const users = [];
    for (let i = 0; i < count; i++) {
      try { users.push(parseHEntity(r)); }
      catch(e) { console.error('[Users parser] entity', i, '/', count, 'failed:', e.message); break; }
    }
    return { count, users };
  };

  // HighScoreData (IN 416): {i:itemId}{i:count} en dan per regel {s:naam}{s:waarde}. Geen user-ids:
  // die zoekt lm-bridge.js erbij via Room.users en de userdatabase.
  window.PacketParsers.IN.HighScoreData = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    const itemId = r.int(), count = r.int(), entries = [];
    for (let i = 0; i < count; i++) {
      try { entries.push({ name: r.str(), value: r.str() }); }
      catch(e) { console.error('[HighScoreData parser] regel', i, '/', count, 'failed:', e.message); break; }
    }
    return { itemId, count, entries };
  };

  // Laatst ontvangen inhoud per scorebord (itemId) — highscore-boards.js en lm-bridge.js lezen dit
  window.Scoreboards = window.Scoreboards || {};
  window.onPacket('HighScoreData', p => {
    if (!p.parsed) return;
    window.Scoreboards[p.parsed.itemId] = { itemId: p.parsed.itemId, entries: p.parsed.entries, updatedAt: Date.now(), roomId: window.Room && window.Room.id };
  });

  // UserRemove (IN): index sent as string in Nitro protocol
  window.PacketParsers.IN.UserRemove = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    try { return { index: parseInt(r.str()) }; } catch(e) { return null; }
  };

  // Objects (IN): floor items — ported from C# ObjectsParser (works 100%)
  window.PacketParsers.IN.Objects = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    const owners = {}; const oc = r.int();
    for (let i=0;i<oc;i++) { const oid=r.int(); owners[oid]=r.str(); }
    const count = r.int(); const items = [];
    for (let i=0;i<count;i++) {
      try {
        const id          = r.int();
        const typeId      = r.int();
        const x           = r.int(); const y = r.int();
        const facing      = r.int();
        const z           = r.str();
        const sizeZ       = r.str();
        const extra       = r.int();
        // Unique edition number/size pair (flag 0x100) comes right after the stuff body, BEFORE
        // expires/usagePolicy — confirmed byte-exact on a real LTD capture; see parseStuff.
        const stuff       = parseStuff(r);
        const expires     = r.int();
        const usagePolicy = r.int();
        const ownerId     = r.int();
        const ownerName   = owners[ownerId] || '';
        if (typeId < 0) r.str(); // identifier for negative kind
        items.push({ id, typeId, x, y, z: parseFloat(z), sizeZ, extra, facing, stuff, expires, usagePolicy, ownerId, ownerName });
      } catch(e) { console.error('[Objects item #'+(i+1)+']', e); break; }
    }
    return { count: items.length, items };
  };

  // ObjectAdd (IN): a single floor item placed live during the session — NOT re-sent via
  // Objects (that packet only carries the full/initial room dump). Same per-item layout
  // as Objects' inner loop, but exactly one item and no owners table — the owner name is
  // inlined right after ownerId instead of being looked up. Confirmed field-for-field
  // against a real capture: {i:id}{i:typeId}{i:x}{i:y}{i:facing}{s:z}{s:sizeZ}{i:extra}
  // {i:dataTypeRaw}{...stuff...}[{i:uniqueSerial}{i:uniqueSerialSize} if flag 0x100]
  // {i:expires}{i:usagePolicy}{i:ownerId}{s:ownerName}.
  window.PacketParsers.IN.ObjectAdd = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    const id          = r.int();
    const typeId      = r.int();
    const x           = r.int(); const y = r.int();
    const facing      = r.int();
    const z           = r.str();
    const sizeZ       = r.str();
    const extra       = r.int();
    const stuff       = parseStuff(r);
    const expires     = r.int();
    const usagePolicy = r.int();
    const ownerId     = r.int();
    const ownerName   = r.str();
    if (typeId < 0) r.str(); // identifier for negative kind
    return { id, typeId, x, y, z: parseFloat(z), sizeZ, extra, facing, stuff, expires, usagePolicy, ownerId, ownerName };
  };

  // CameraStorageUrl (IN): fires whenever the camera has a new preview/photo filename
  // available — including just from posing, not only after a real photo is taken (see
  // photo-library.js's RenderRoom-gated capture for how that's filtered out). Payload is
  // just the bare filename (e.g. "b64a34a1-61d9-4454-988c-619bd18ea86c.png"), confirmed
  // via two real captures — combine with the known base URL to get the real photo.
  window.PacketParsers.IN.CameraStorageUrl = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    return { filename: r.str() };
  };

  // Items (IN): wall items — owners map, then items; id comes as string
  window.PacketParsers.IN.Items = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    const owners = {}; const oc = r.int();
    for (let i=0;i<oc;i++) { const oid=r.int(); owners[oid]=r.str(); }
    const count = r.int(); const items = [];
    for (let i=0;i<count;i++) {
      try {
        const id       = parseInt(r.str());
        const typeId   = r.int();
        const location = r.str();
        const state    = r.str();
        r.int(); r.int(); // expiry, usagePolicy
        const ownerId  = r.int();
        items.push({ id, typeId, location, state, ownerId, ownerName: owners[ownerId]||'' });
      } catch(e) { break; }
    }
    return { count: items.length, items };
  };

  // HeightMap (IN): floor height grid — width, count, then count uint16 tile values
  // tile 0xFFFF = wall/void; otherwise raw height value (Nitro fixed-point)
  window.PacketParsers.IN.HeightMap = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    try {
      const width = r.int();
      const count = r.int();
      const rows = Math.ceil(count / width);
      const flat = [];
      for (let i = 0; i < count; i++) flat.push(r.short());
      const grid = [];
      for (let y = 0; y < rows; y++) {
        const row = flat.slice(y * width, (y + 1) * width);
        grid.push(row.map(v => v === 0xFFFF ? '----' : String(v).padStart(4)).join(' '));
      }
      return { width, rows, grid: grid.join('\n') };
    } catch(e) { return null; }
  };

  // --- Room State Engine ---
  // Room.users keyed by room index (matches UserUpdate/UserRemove)
  window.Room = { id: null, name: null, ownerName: null, users: {}, floorItems: {}, wallItems: {}, wallHeight: null, floorPlan: null, floorPlanScale: null, hideWalls: null, wallThickness: null, floorThickness: null, floorType: null, wallType: null, landscapeType: null };

  // FurniData: typeId → {name, description, classname} for floor and wall items
  window.FurniData = { floor: {}, wall: {}, ready: false };
  fetch('https://images.leet.city/leet-asset-bundles/gamedata/leet_furni.json')
    .then(function(r){ return r.json(); })
    .then(function(d){
      (d.roomitemtypes&&d.roomitemtypes.furnitype||[]).forEach(function(f){
        window.FurniData.floor[f.id]={name:f.name,description:f.description,classname:f.classname};
      });
      (d.wallitemtypes&&d.wallitemtypes.furnitype||[]).forEach(function(f){
        window.FurniData.wall[f.id]={name:f.name,description:f.description,classname:f.classname};
      });
      window.FurniData.ready=true;
      console.log('[FurniData] loaded',Object.keys(window.FurniData.floor).length,'floor +',Object.keys(window.FurniData.wall).length,'wall');
    })
    .catch(function(e){ console.warn('[FurniData] load failed:',e); });

  window.onPacket('RoomReady', p => {
    if (p.parsed) window.Room.id = p.parsed.roomId;
    window.Room.name = null;
    window.Room.ownerName = null;
    window.Room.users = {};
    window.Room.floorItems = {};
    window.Room.wallItems = {};
    window.Room.wallHeight = null;
    window.Room.floorPlan = null;
    window.Room.floorPlanScale = null;
    window.Room.hideWalls = null;
    window.Room.wallThickness = null;
    window.Room.floorThickness = null;
    window.Room.floorType = null;
    window.Room.wallType = null;
    window.Room.landscapeType = null;
  });

  // FloorHeightMap: scale flag, wallHeight, floorPlan (the char-per-tile map string
  // 'UpdateFloorProperties' expects back verbatim — x=void, 0-9/a-z=height). The scale
  // flag matches @nitrots/nitro-renderer's FloorHeightMapMessageParser exactly: it picks
  // the tile-height unit used to build the room's wall geometry (true=32, false=64) — the
  // Room Viewer must feed this through to FloorHeightMapMessageParser.parseModel() rather
  // than hardcoding a value, or wall-mounted item heights come out systematically wrong.
  window.PacketParsers.IN.FloorHeightMap = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    try {
      const scale = r.bool();
      const wallHeight = r.int();
      const floorPlan = r.str();
      return { scale, wallHeight, floorPlan };
    } catch(e) { return null; }
  };
  window.onPacket('FloorHeightMap', p => {
    if (!p.parsed) return;
    window.Room.wallHeight = p.parsed.wallHeight;
    window.Room.floorPlan = p.parsed.floorPlan;
    window.Room.floorPlanScale = p.parsed.scale;
  });

  // RoomVisualizationSettings: hideWalls, wallThickness, floorThickness — the other
  // half of what 'UpdateFloorProperties' needs to fully reproduce a room's wall look.
  // @nitrots/nitro-renderer's own RoomVisualizationSettingsParser doesn't use the two raw
  // ints directly — it clamps each to [-2,1] then applies 2**x (so raw -1/0/1 become
  // 0.5/1/2), and that transformed value is what actually goes into
  // updateRoomInstancePlaneThickness. Matching that exactly here.
  window.PacketParsers.IN.RoomVisualizationSettings = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    try {
      const hideWalls = r.bool();
      let wallThicknessRaw = r.int();
      let floorThicknessRaw = r.int();
      wallThicknessRaw = wallThicknessRaw < -2 ? -2 : wallThicknessRaw > 1 ? 1 : wallThicknessRaw;
      floorThicknessRaw = floorThicknessRaw < -2 ? -2 : floorThicknessRaw > 1 ? 1 : floorThicknessRaw;
      const wallThickness = Math.pow(2, wallThicknessRaw);
      const floorThickness = Math.pow(2, floorThicknessRaw);
      return { hideWalls, wallThickness, floorThickness };
    } catch(e) { return null; }
  };
  window.onPacket('RoomVisualizationSettings', p => {
    if (!p.parsed) return;
    window.Room.hideWalls = p.parsed.hideWalls;
    window.Room.wallThickness = p.parsed.wallThickness;
    window.Room.floorThickness = p.parsed.floorThickness;
  });

  // One marketplace furni: type 1 = floor item (classId + stuff data), 2 = wall item (classId +
  // extra text), 3 = limited edition (classId, edition number, edition size).
  function parseMarketFurni(r) {
    const category = r.int();
    const f = { category, classId: category >= 1 && category <= 3 ? r.int() : 0 };
    if (category === 1) f.stuff = parseStuff(r);
    else if (category === 2) f.extra = r.str();
    else if (category === 3) { f.uniqueSerial = r.int(); f.uniqueSerialSize = r.int(); }
    return f;
  }

  // MarketPlaceOffers (IN, wireId 680): public marketplace listings, sent in response to
  // GetMarketplaceOffers: count, then per offer offerId, status, furni, price, minutes left,
  // average price, number of offers; then the total number of results. For limited editions
  // `count`/`cap` stay the edition number/size (that is what the readers of this packet expect).
  window.PacketParsers.IN.MarketPlaceOffers = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    try {
      const total = r.int();
      const offers = [];
      for (let i = 0; i < total; i++) {
        const offerId = r.int();
        const flag = r.int();
        const furni = parseMarketFurni(r);
        const price = r.int();
        const minutesLeft = r.int();
        const avgPrice = r.int();
        const offerCount = r.int();
        const ltd = furni.category === 3;
        offers.push(Object.assign({ offerId, flag }, furni, {
          count: ltd ? furni.uniqueSerial : offerCount, cap: ltd ? furni.uniqueSerialSize : null,
          offerCount, price, avgPrice, minutesLeft,
        }));
      }
      const totalFound = r.remaining() >= 4 ? r.int() : total;
      return { total, totalFound, offers };
    } catch(e) { console.error('[MarketPlaceOffers parser]', e); return null; }
  };

  // MarketPlaceOwnOffers (IN 3884): YOUR OWN marketplace listings: credits waiting, count, then per
  // offer offerId, status, furni, price, minutes left (negative = expired that long ago), average
  // price. `expiryField` is the minutes left, `fieldA` the furni class id (names kept for existing users).
  // Minutes -> "Xd Yh" (or "<1h" for anything under an hour) — used for expiryField below so
  // the Packet Logger's detail view shows something readable next to the raw minute count.
  function _formatDaysHours(mins) {
    const abs = Math.abs(mins);
    const days = Math.floor(abs / 1440);
    const hours = Math.floor((abs % 1440) / 60);
    const span = days > 0 ? days + 'd ' + hours + 'h' : (hours > 0 ? hours + 'h' : '<1h');
    return mins < 0 ? span + ' ago' : span + ' left';
  }

  window.PacketParsers.IN.MarketPlaceOwnOffers = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    try {
      const creditsWaiting = r.int();
      const count = r.int();
      const offers = [];
      for (let i = 0; i < count; i++) {
        const offerId = r.int();
        const status = r.int();
        const furni = parseMarketFurni(r);
        const price = r.int();
        const expiryField = r.int();
        const avgPrice = r.int();
        offers.push(Object.assign({ offerId, status, fieldA: furni.classId }, furni,
          { price, avgPrice, expiryField, expiryLabel: _formatDaysHours(expiryField), expired: expiryField < 0 }));
      }
      return { creditsWaiting, count, offers };
    } catch(e) { console.error('[MarketPlaceOwnOffers parser]', e); return null; }
  };

  // GetGuestRoomResult carries the real room name/owner; RoomReady only has the numeric roomId.
  // It also answers info requests about OTHER rooms (teleport-counter, room info in the
  // navigator), so only the room being entered or the current one may set the name. It can
  // arrive before or after RoomReady.
  let _enteredRoom = null;
  function applyRoomInfo(room) {
    window.Room.name = room.roomName;
    window.Room.ownerName = room.ownerName;
  }
  window.onPacket('GetGuestRoomResult', p => {
    if (!p.parsed || !p.parsed.room) return;
    const room = p.parsed.room;
    if (p.parsed.entered) _enteredRoom = room;
    if (room.flatId === window.Room.id) applyRoomInfo(room);
  });
  window.onPacket('RoomReady', p => {
    if (p.parsed && _enteredRoom && _enteredRoom.flatId === p.parsed.roomId) applyRoomInfo(_enteredRoom);
  });

  window.onPacket('Users', p => {
    if (!p.parsed) return;
    p.parsed.users.forEach(u => { window.Room.users[u.index] = u; });
  });

  window.onPacket('UserUpdate', p => {
    if (!p.parsed) return;
    p.parsed.updates.forEach(e => {
      const u = window.Room.users[e.index];
      if (u) {
        u.x = e.x; u.y = e.y; u.z = e.z;
        u.headDir = e.headDir; u.bodyDir = e.bodyDir;
        u.action  = e.action;
      }
    });
  });

  window.onPacket('UserChange', p => {
    if (!p.parsed) return;
    const u = window.Room.users[p.parsed.index];
    if (u) {
      u.figure = p.parsed.figure;
      u.gender = p.parsed.gender;
      u.motto  = p.parsed.motto;
      u.achievementScore = p.parsed.achievementScore;
    }
  });

  window.onPacket('UserRemove', p => {
    if (!p.parsed) return;
    delete window.Room.users[p.parsed.index];
  });

  window.onPacket('Objects', p => {
    if (!p.parsed) return;
    p.parsed.items.forEach(f => {
      const fd = window.FurniData.floor[f.typeId];
      if (fd) { f.furniName = fd.name; f.furniDesc = fd.description; f.classname = fd.classname; }
      window.Room.floorItems[f.id] = f;
    });
  });

  window.onPacket('ObjectAdd', p => {
    if (!p.parsed) return;
    const f = p.parsed;
    const fd = window.FurniData.floor[f.typeId];
    if (fd) { f.furniName = fd.name; f.furniDesc = fd.description; f.classname = fd.classname; }
    window.Room.floorItems[f.id] = f;
  });

  // ObjectUpdate (IN): a floor item moved and/or rotated — fires for both. Same per-item
  // field layout as Objects/ObjectAdd (id, typeId, x, y, facing, z, sizeZ, extra,
  // dataTypeRaw, stuff, expires, usagePolicy, ownerId) but with no trailing ownerName —
  // confirmed field-for-field against two real captures (a rotate: facing 2->4 with every
  // other field identical, and a move: x 6->7 with facing/y unchanged), 13 tokens exactly
  // consumed both times with nothing left over.
  window.PacketParsers.IN.ObjectUpdate = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    try {
      const id          = r.int();
      const typeId      = r.int();
      const x           = r.int(); const y = r.int();
      const facing      = r.int();
      const z           = r.str();
      const sizeZ       = r.str();
      const extra       = r.int();
      const stuff       = parseStuff(r);
      const expires     = r.int();
      const usagePolicy = r.int();
      const ownerId     = r.int();
      if (typeId < 0) r.str(); // identifier for negative kind
      return { id, typeId, x, y, z: parseFloat(z), sizeZ, extra, facing, stuff, expires, usagePolicy, ownerId };
    } catch(e) { return null; }
  };
  window.onPacket('ObjectUpdate', p => {
    if (!p.parsed) return;
    const f = p.parsed;
    const existing = window.Room.floorItems[f.id];
    if (!existing) {
      const fd = window.FurniData.floor[f.typeId];
      if (fd) { f.furniName = fd.name; f.furniDesc = fd.description; f.classname = fd.classname; }
    }
    if (existing) { f.furniName = existing.furniName; f.furniDesc = existing.furniDesc; f.classname = existing.classname; f.ownerName = existing.ownerName; }
    window.Room.floorItems[f.id] = f;
  });

  // SlideObjectBundle: TWO different packets carry this name on this hotel.
  //  360  = wired movements: count, then per entry a type: 0 = user move, 1 = furni move/rotate,
  //         3 = user turns.
  //  3207 = roller: old/new tile, the items on it, the roller's id and optionally one user.
  // Both give items [{id, x, y, z, facing, oldX, oldY}] (no facing for a roller: it doesn't turn
  // items) and users [{index, x, y, z}] or, for a turn, {index, headDir, bodyDir}.
  window.PacketParsers.IN.SlideObjectBundle = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    try {
      const items = [], users = [];
      if (new DataView(raw).getUint16(4) === 3207) {
        const oldX = r.int(), oldY = r.int(), x = r.int(), y = r.int();
        const count = r.int();
        for (let i = 0; i < count; i++) {
          const id = r.int();
          r.str(); // oldZ
          items.push({ id, x, y, z: parseFloat(r.str()), oldX, oldY });
        }
        const rollerId = r.int();
        if (r.remaining() >= 4 && r.int() !== 0) { // 0 = no user, 1 = walks, 2 = slides
          const index = r.int();
          r.str(); // oldZ
          users.push({ index, x, y, z: parseFloat(r.str()) });
        }
        return { items, users, rollerId };
      }
      const count = r.int();
      for (let i = 0; i < count; i++) {
        const type = r.int();
        if (type === 3) {
          const index = r.int(), headDir = r.int(), bodyDir = r.int();
          users.push({ index, headDir, bodyDir });
          continue;
        }
        if (type !== 0 && type !== 1) break; // unknown entry: its length is unknown too
        const oldX = r.int(), oldY = r.int(), x = r.int(), y = r.int();
        r.str(); // oldZ
        const z = parseFloat(r.str());
        const id = r.int();
        if (type === 1) {
          r.int(); // animation time
          items.push({ id, x, y, z, facing: r.int(), oldX, oldY });
        } else {
          r.int(); r.int(); // move type, animation time
          const bodyDir = r.int(), headDir = r.int();
          users.push({ index: id, x, y, z, headDir, bodyDir });
        }
      }
      return { items, users };
    } catch(e) { return null; }
  };
  window.onPacket('SlideObjectBundle', p => {
    if (!p.parsed) return;
    p.parsed.items.forEach(({ id, x, y, z, facing }) => {
      const item = window.Room.floorItems[id];
      if (item) { item.x = x; item.y = y; item.z = z; if (facing !== undefined) item.facing = facing; }
    });
    p.parsed.users.forEach(e => {
      const u = window.Room.users[e.index];
      if (!u) return;
      ['x', 'y', 'z', 'headDir', 'bodyDir'].forEach(k => { if (e[k] !== undefined) u[k] = e[k]; });
    });
  });

  // An item's contents changed: take the new stuff data, keep the edition number if it isn't resent
  function applyStuff(id, stuff) {
    const item = window.Room.floorItems[id];
    if (!item) return;
    const old = item.stuff || {};
    if (old.uniqueSerial !== undefined && stuff.uniqueSerial === undefined) {
      stuff = Object.assign({}, stuff, { uniqueSerial: old.uniqueSerial, uniqueSerialSize: old.uniqueSerialSize });
    }
    item.stuff = stuff;
  }

  // ObjectDataUpdate (IN): a SINGLE floor item's contents changed (e.g. a lamp toggled): id as a
  // string, then its stuff data. `state` is the state text, undefined for kinds without one.
  window.PacketParsers.IN.ObjectDataUpdate = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    try {
      const id    = parseInt(r.str());
      const stuff = parseStuff(r);
      return { id, state: stuff.state, stuff };
    } catch(e) { return null; }
  };
  window.onPacket('ObjectDataUpdate', p => {
    if (p.parsed) applyStuff(p.parsed.id, p.parsed.stuff);
  });

  // ObjectRemove (IN 2703, already named in pkt.js): a floor item was picked up / removed
  // from the room. Only the item id (a string) is parsed — that's all window.Room needs to
  // drop it, and the handful of trailing bytes after the id in a real capture didn't split
  // evenly into a clean int/bool layout on a single sample, so rather than guess, we simply
  // don't read past the id (per this repo's own "don't guess a byte layout" policy — reading
  // fields we don't actually need would just risk misparsing without any benefit).
  window.PacketParsers.IN.ObjectRemove = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    try {
      const id = parseInt(r.str());
      return { id };
    } catch(e) { return null; }
  };
  window.onPacket('ObjectRemove', p => {
    if (!p.parsed) return;
    delete window.Room.floorItems[p.parsed.id];
  });

  // ObjectRemoveMultiple (IN 402): {i:count}{i:id}*count{i:pickerId}, several floor items removed
  // at once. Room Inspector injects this with pickerId -1 to hide tiles only on your own screen:
  // those are still in the room, so they stay listed.
  window.PacketParsers.IN.ObjectRemoveMultiple = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    try {
      const count = r.int(), ids = [];
      for (let i = 0; i < count; i++) ids.push(r.int());
      return { count, ids, pickerId: r.int() };
    } catch(e) { return null; }
  };
  window.onPacket('ObjectRemoveMultiple', p => {
    if (!p.parsed || p.parsed.pickerId === -1) return;
    p.parsed.ids.forEach(id => { delete window.Room.floorItems[id]; });
  });

  // RoomProperty (IN 2454, already named RoomPropertyMessageEvent in pkt.js): the room's
  // real floor/wallpaper/landscape type — sent as 3 separate packets on room entry, each a
  // {type, value} string pair (type is literally "floor"/"wallpaper"/"landscape", value is
  // the type id as a string, e.g. "103"). Matches @nitrots/nitro-renderer's own
  // RoomPaintParser format exactly. Confirmed via three real captures on room entry.
  window.PacketParsers.IN.RoomProperty = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    try {
      const type = r.str();
      const value = r.str();
      return { type, value };
    } catch(e) { return null; }
  };
  window.onPacket('RoomProperty', p => {
    if (!p.parsed) return;
    if (p.parsed.type === 'floor') window.Room.floorType = p.parsed.value;
    else if (p.parsed.type === 'wallpaper') window.Room.wallType = p.parsed.value;
    else if (p.parsed.type === 'landscape') window.Room.landscapeType = p.parsed.value;
  });

  // ObjectsDataUpdate (IN): MULTIPLE floor items' contents changed in one packet: count, then per
  // item the id (an int here, not a string) and its stuff data.
  window.PacketParsers.IN.ObjectsDataUpdate = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    try {
      const count = r.int();
      const items = [];
      for (let i = 0; i < count; i++) {
        const id = r.int();
        const stuff = parseStuff(r);
        items.push({ id, state: stuff.state, stuff });
      }
      return { items };
    } catch(e) { return null; }
  };
  window.onPacket('ObjectsDataUpdate', p => {
    if (p.parsed) p.parsed.items.forEach(({ id, stuff }) => applyStuff(id, stuff));
  });

  window.onPacket('Items', p => {
    if (!p.parsed) return;
    p.parsed.items.forEach(f => {
      const fd = window.FurniData.wall[f.typeId];
      if (fd) { f.furniName = fd.name; f.furniDesc = fd.description; f.classname = fd.classname; }
      window.Room.wallItems[f.id] = f;
    });
  });

  // ItemAdd (IN 2187, already named ItemAddMessageEvent in pkt.js): a single wall item
  // placed live during the session — NOT re-sent via Items (that packet only carries the
  // full/initial room dump). Same per-item layout as Items' inner loop, but exactly one item
  // and no owner table — ownerName is inlined right after ownerId instead of being looked up.
  // Confirmed field-for-field against a real capture: {s:id}{i:typeId}{s:location}{s:state}
  // {i:unknown -1}{i:unknown 0}{i:ownerId}{s:ownerName}, no leftover bytes.
  window.PacketParsers.IN.ItemAdd = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    try {
      const id       = parseInt(r.str());
      const typeId   = r.int();
      const location = r.str();
      const state    = r.str();
      r.int(); r.int(); // unknown, unknown (mirrors Items' discarded expiry/usagePolicy pair)
      const ownerId   = r.int();
      const ownerName = r.str();
      return { id, typeId, location, state, ownerId, ownerName };
    } catch(e) { return null; }
  };
  function onWallItemAddOrUpdate(p) {
    if (!p.parsed) return;
    const f = p.parsed;
    const fd = window.FurniData.wall[f.typeId];
    if (fd) { f.furniName = fd.name; f.furniDesc = fd.description; f.classname = fd.classname; }
    window.Room.wallItems[f.id] = f;
  }
  window.onPacket('ItemAdd', onWallItemAddOrUpdate);

  // ItemUpdate (IN 2009, already named ItemUpdateMessageEvent in pkt.js): fires whenever an
  // existing wall item changes (moved and/or state toggled) — byte-for-byte the same layout
  // as ItemAdd, confirmed against a real capture of the same item (id "11187313") both times:
  // location was unchanged, state string stayed "0", only the second unknown int differed
  // (0 on add, 1 here). Reuses ItemAdd's parser/handler since the wire format is identical.
  window.PacketParsers.IN.ItemUpdate = window.PacketParsers.IN.ItemAdd;
  window.onPacket('ItemUpdate', onWallItemAddOrUpdate);

  // ItemRemove (IN 3208, already named ItemRemoveMessageEvent in pkt.js): a wall item picked
  // up/removed live. Confirmed via real capture, no leftover bytes: {s:id}{i:userId} — the
  // second field matched the known owner id (4106885 / "187alex") from earlier captures.
  window.PacketParsers.IN.ItemRemove = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    try {
      const id = parseInt(r.str());
      const userId = r.int();
      return { id, userId };
    } catch(e) { return null; }
  };
  window.onPacket('ItemRemove', p => {
    if (!p.parsed) return;
    delete window.Room.wallItems[p.parsed.id];
  });

  window._selfName = null;

  // --- Inventory ---

  // Same stuff data as room items, but stored as {category, data, uniqueSerial?, uniqueSerialSize?}.
  // Every kind must be read completely: one unread field misaligns all items after it in the
  // same FurniList packet and cuts the inventory short.
  function parseInventoryStuff(r) {
    const { category, uniqueSerial, uniqueSerialSize, ...data } = parseStuff(r);
    const result = { category, data: Object.keys(data).length ? data : null };
    if (uniqueSerial !== undefined) { result.uniqueSerial = uniqueSerial; result.uniqueSerialSize = uniqueSerialSize; }
    return result;
  }

  function parseInventoryItem(r) {
    const placementId      = r.int();
    const type             = r.str();  // "S"=floor, "I"=wall
    const id               = r.int();
    const typeId           = r.int();
    const specialType      = r.int();
    const stuff            = parseInventoryStuff(r);
    const recyclable       = r.bool();
    const tradeable        = r.bool();
    const groupable        = r.bool();
    const sellable         = r.bool();
    const secondsToExpiration = r.int();
    const rentPeriodStarted   = r.bool();
    const roomId           = r.int();
    let slotId = null, extra = -1;
    if (type === 'S') { slotId = r.str(); extra = r.int(); }
    return { placementId, type, id, typeId, specialType, stuff, recyclable, tradeable, groupable, sellable, secondsToExpiration, rentPeriodStarted, roomId, slotId, extra };
  }

  // FurniListEvent (IN 994): paged full inventory — 2 header ints (totalPages, pageIndex) before itemCount
  window.PacketParsers.IN.FurniList = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    try {
      const totalPages = r.int();
      const pageIndex  = r.int();
      const count      = r.int();
      const items = [];
      for (let i = 0; i < count; i++) {
        try { items.push(parseInventoryItem(r)); }
        catch(e) { console.error('[FurniList item #'+(i+1)+']', e); break; }
      }
      return { totalPages, pageIndex, count: items.length, items };
    } catch(e) { return null; }
  };

  // FurniListAddOrUpdateEvent (IN 104): single item add or update
  window.PacketParsers.IN.FurniListAddOrUpdate = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    try { return parseInventoryItem(r); } catch(e) { return null; }
  };

  // FurniListRemoveEvent (IN 159): item removed from inventory
  window.PacketParsers.IN.FurniListRemove = raw => {
    const r = window.makeReader(raw); if (!r) return null;
    try { return { itemId: r.int() }; } catch(e) { return null; }
  };

  // CatalogPage (IN): uses GPacket + extended adapter for peekType/isEOF/seek
  window.PacketParsers.IN.CatalogPage = function(raw) {
    if (!raw || raw.byteLength <= 6) return null;
    try {
      const pkt = new window.GPacket(raw);
      pkt.isEOF        = () => pkt.offset >= pkt.buffer.byteLength;
      pkt.getReadIndex = () => pkt.offset;
      pkt.setReadIndex = (i) => { pkt.offset = i; };
      pkt.peekType     = () => {
        const rem = pkt.buffer.byteLength - pkt.offset;
        if (rem <= 0) return null;
        if (rem >= 2) {
          const slen = pkt._view.getUint16(pkt.offset);
          if (slen > 0 && slen <= 512 && slen <= rem - 2) {
            let ok = true;
            for (let j = 0; j < Math.min(slen, 8); j++) {
              const c = pkt._view.getUint8(pkt.offset + 2 + j);
              if (c < 32 || c > 126) { ok = false; break; }
            }
            if (ok) return 'string';
          }
        }
        if (rem >= 4) {
          const n = pkt._view.getInt32(pkt.offset);
          if (n < -1000000) return 'hex';
        }
        const b = pkt._view.getUint8(pkt.offset);
        if (b === 0 || b === 1) return 'boolean';
        return 'int';
      };
      pkt.readHex = () => pkt._view.getUint8(pkt.offset++);
      return new CatalogPage(pkt);
    } catch(e) {
      console.error('[CatalogPage parser]', e);
      return null;
    }
  };

  // Inventory state: keyed by furni id
  window.Inventory = { items: {}, totalPages: 0, loaded: false };

  window.onPacket('FurniList', p => {
    if (!p.parsed) return;
    if (p.parsed.pageIndex === 0) { window.Inventory.items = {}; window.Inventory.loaded = false; }
    p.parsed.items.forEach(item => {
      const fd = window.FurniData[item.type === 'S' ? 'floor' : 'wall'][item.typeId];
      if (fd) { item.furniName = fd.name; item.classname = fd.classname; }
      window.Inventory.items[item.id] = item;
    });
    window.Inventory.totalPages = p.parsed.totalPages;
    if (p.parsed.pageIndex >= p.parsed.totalPages - 1) {
      window.Inventory.loaded = true;
      console.log('[Inventory] loaded', Object.keys(window.Inventory.items).length, 'items');
    }
  });

  window.onPacket('FurniListAddOrUpdate', p => {
    if (!p.parsed) return;
    const fd = window.FurniData[p.parsed.type === 'S' ? 'floor' : 'wall'][p.parsed.typeId];
    if (fd) { p.parsed.furniName = fd.name; p.parsed.classname = fd.classname; }
    window.Inventory.items[p.parsed.id] = p.parsed;
  });

  // The removed id is the item's first id (placementId), which isn't always the key used here
  window.onPacket('FurniListRemove', p => {
    if (!p.parsed) return;
    const items = window.Inventory.items, itemId = p.parsed.itemId;
    let key = itemId;
    if (!items[itemId] || items[itemId].placementId !== itemId) {
      for (const k in items) if (items[k].placementId === itemId) { key = k; break; }
    }
    delete items[key];
  });

  // --- Friends ---

  // FriendListFragment: totalFragments, fragmentIndex, count, then the friends
  window.PacketParsers.IN.FriendListFragment = function(raw) {
    const r = window.makeReader(raw); if (!r) return null;
    try {
      const totalFragments = r.int(), fragmentIndex = r.int(), friendCount = r.int();
      const friends = [];
      for (let i = 0; i < friendCount; i++) {
        friends.push({
          id: r.int(), name: r.str(), gender: r.int(), online: r.bool(), followingAllowed: r.bool(),
          figure: r.str(), categoryId: r.int(), motto: r.str(), realName: r.str(), lastAccess: r.str(),
          persistedMessageUser: r.bool(), vip: r.bool(), pocketHabbo: r.bool(), relationshipStatus: r.short(),
        });
      }
      return { totalFragments, fragmentIndex, friendCount, friends };
    } catch(e) { console.error('[FriendListFragment]', e); return null; }
  };

  // Friend state: keyed by user id
  window.Friends = { friends: {} };

  window.onPacket('FriendListFragment', p => {
    if (!p.parsed) return;
    p.parsed.friends.forEach(f => { window.Friends.friends[f.id] = f; });
    console.log('[Friends] fragment', p.parsed.fragmentIndex, '/', p.parsed.totalFragments,
      '—', Object.keys(window.Friends.friends).length, 'friends total');
  });

})();
