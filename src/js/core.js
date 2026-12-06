      (function () {
        "use strict";
        /* Twitch埋め込みの parent 指定。
           このページは Muse のシェル（外側ページ）の中に iframe で入れ子表示
           されるため、Twitch 側は「自分のホスト名」だけでなく祖先フレームの
           ドメインまで含めた全ドメインが parent に列挙されていないと
           「このコンテンツはブロックされました」と表示して再生しない。
           そこで実行時に辿れるドメインをすべて集めて parent に並べる。 */
        function hostOf(url) {
          if (!url) return "";
          try { return new URL(url).hostname || ""; } catch (e) {
            var m = String(url).match(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\/([^\/:?#]+)/);
            return m ? m[1] : "";
          }
        }
        function parentHosts() {
          var hosts = [];
          function add(h) {
            if (!h) return;
            h = String(h).toLowerCase();
            if (h === "null") return;
            if (hosts.indexOf(h) === -1) hosts.push(h);
          }
          add(location.hostname);
          try {
            var anc = location.ancestorOrigins;
            if (anc) {
              for (var i = 0; i < anc.length; i++) add(hostOf(anc[i]) || anc[i]);
            }
          } catch (e) {}
          add(hostOf(document.referrer));
          if (!hosts.length) hosts.push("localhost");
          return hosts;
        }
        var PARENT_QS = parentHosts().map(function (h) {
          return "parent=" + encodeURIComponent(h);
        }).join("&");
        var REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        var DARKCHAT = window.matchMedia("(prefers-color-scheme: dark)").matches;

        var ICON_CHAT = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>';
        var ICON_DM = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 11h11M4 16h14"/></svg>';
        var ICON_FS = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>';
        var ICON_EXT = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M15 3h6v6"/><path d="M10 14L21 3"/></svg>';
        var ICON_SWAP = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3L3 7l4 4"/><path d="M3 7h13"/><path d="M17 13l4 4-4 4"/><path d="M21 17H8"/></svg>';
        var ICON_MONITOR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/><path d="M10.5 8.2v4.6L14.8 10.5z" fill="currentColor" stroke="none"/></svg>';

        var state = {
          count: 1,
          col: 0.5,
          row: 0.5,
          active: 0,
          order: [0, 1, 2, 3],
          theater: false,
          uiOpen: false,
          dmSpeed: 170,
          dmColor: "#ffffff",
          dmOpacity: 1,
          masterVolume: 0.8,
          masterMuted: true,
          volLink: true,
          winVolumes: [1, 1, 1, 1],
          sinkId: "",
          favorites: []
        };

