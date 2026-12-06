        /* ---------------- init ---------------- */
        /* 保存があれば復元する：窓の数（上の state.count に読込済み）・
           各窓の配信者・チャット開閉・弾幕 ON/OFF・弾幕の速さ。
           保存がなければ従来どおり窓1つ・配信未設定・お気に入り空で始まる。 */
        applyUiOpen();
        document.getElementById("dmSpeed").value = state.dmSpeed;
        dmColorEl.value = state.dmColor;
        dmOpacityEl.value = String(Math.round(state.dmOpacity * 100));
        dmOpacityVal.textContent = Math.round(state.dmOpacity * 100) + "%";
        syncCountSegs();
        wins.forEach(function (w, i) {
          if (savedDanmakus && typeof savedDanmakus[i] === "boolean") w.danmaku = savedDanmakus[i];
          w.refs.dmBtn.setAttribute("aria-pressed", String(w.danmaku));
          setChat(w, savedChats && typeof savedChats[i] === "boolean" ? savedChats[i] : true);
          if (savedChannels && savedChannels[i]) {
            var ch = parseChannel(savedChannels[i]);
            if (ch) setChannel(w, ch, false);
          }
        });
        renderFavorites();
        if (!wins[state.active] || !winVisible(wins[state.active])) state.active = state.order[0];
        setActive(state.active);
        applyLayout();
        updateSwapUI();
        restoring = false;
        saveState(); /* 復元した内容を正規化して保存し直す */
        updateDmAllBtn();
        refreshDevices();
      })();
