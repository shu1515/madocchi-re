        /* ---------------- persistence (localStorage) ----------------
           お気に入り・最後に開いていた配信者・窓の数をこのブラウザに保存し、
           次回開いたときに復元する。GitHub Pages など単独ページとして開いた
           ときも同じキーで効く。保存できない環境（プライベートモード等）では
           例外を握りつぶして通常動作を続ける。 */
        var STORAGE_KEY = "madocchi-multiviewer:v1";
        /* 永続データの読み書きはこの storage 経由に集約する。
           キーと保存形式は従来どおり（"madocchi-multiviewer:v1" の JSON）で、
           既存ユーザーの保存データはそのまま読み込める。形式を変えるときは
           キーのバージョンを上げて移行処理を書くこと。 */
        var storage = {
          load: function () {
            try {
              var raw = localStorage.getItem(STORAGE_KEY);
              if (!raw) return null;
              var data = JSON.parse(raw);
              return (data && typeof data === "object") ? data : null;
            } catch (e) { return null; }
          },
          save: function (data) {
            try {
              localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
            } catch (e) {}
          }
        };
        var restoring = true; /* 初期復元が終わるまで保存しない（復元前の空状態で上書きしないため） */
        function loadSaved() {
          return storage.load();
        }
        var saved = loadSaved();
        var savedChannels = null, savedChats = null, savedDanmakus = null;
        if (saved) {
          if (Array.isArray(saved.favorites)) {
            state.favorites = saved.favorites.filter(function (f) {
              return f && typeof f.id === "string" && /^[a-z0-9_]{3,25}$/.test(f.id);
            }).map(function (f) {
              return { name: (typeof f.name === "string" && f.name.trim()) ? f.name : f.id, id: f.id };
            });
          }
          if (saved.count >= 1 && saved.count <= 4) state.count = Math.floor(saved.count);
          if (typeof saved.col === "number" && saved.col >= 0.15 && saved.col <= 0.85) state.col = saved.col;
          if (typeof saved.row === "number" && saved.row >= 0.15 && saved.row <= 0.85) state.row = saved.row;
          if (typeof saved.dmSpeed === "number" && saved.dmSpeed >= 60 && saved.dmSpeed <= 340) state.dmSpeed = saved.dmSpeed;
          if (typeof saved.dmColor === "string" && /^#[0-9a-fA-F]{6}$/.test(saved.dmColor)) state.dmColor = saved.dmColor.toLowerCase();
          if (typeof saved.dmOpacity === "number" && saved.dmOpacity >= 0.1 && saved.dmOpacity <= 1) state.dmOpacity = saved.dmOpacity;
          if (typeof saved.masterVolume === "number" && saved.masterVolume >= 0 && saved.masterVolume <= 1) state.masterVolume = saved.masterVolume;
          if (typeof saved.masterMuted === "boolean") state.masterMuted = saved.masterMuted;
          if (typeof saved.volLink === "boolean") state.volLink = saved.volLink;
          if (Array.isArray(saved.winVolumes)) {
            saved.winVolumes.forEach(function (v, i) {
              if (i < 4 && typeof v === "number" && v >= 0 && v <= 1) state.winVolumes[i] = v;
            });
          }
          if (Array.isArray(saved.order)) {
            var ordSeen = {}, ordOk = true, ordVals = [];
            saved.order.forEach(function (v) {
              if (typeof v !== "number" || v < 0 || v > 3 || Math.floor(v) !== v || ordSeen[v]) ordOk = false;
              else { ordSeen[v] = true; ordVals.push(v); }
            });
            if (ordOk && ordVals.length === 4) state.order = ordVals;
          }
          if (typeof saved.active === "number" && saved.active >= 0 && saved.active <= 3) state.active = Math.floor(saved.active);
          if (typeof saved.uiOpen === "boolean") state.uiOpen = saved.uiOpen;
          if (Array.isArray(saved.channels)) savedChannels = saved.channels;
          if (Array.isArray(saved.chats)) savedChats = saved.chats;
          if (Array.isArray(saved.danmakus)) savedDanmakus = saved.danmakus;
        }
        function saveState() {
          if (restoring) return;
          try {
            var data = {
              favorites: state.favorites,
              count: state.count,
              channels: wins.map(function (w) { return w.channel || ""; }),
              active: state.active,
              col: state.col,
              row: state.row,
              dmSpeed: state.dmSpeed,
              dmColor: state.dmColor,
              dmOpacity: state.dmOpacity,
              masterVolume: state.masterVolume,
              masterMuted: state.masterMuted,
              volLink: state.volLink,
              winVolumes: state.winVolumes.slice(),
              chats: wins.map(function (w) { return !!w.chat; }),
              danmakus: wins.map(function (w) { return !!w.danmaku; }),
              order: state.order.slice(),
              uiOpen: state.uiOpen
            };
            storage.save(data);
          } catch (e) {}
        }

