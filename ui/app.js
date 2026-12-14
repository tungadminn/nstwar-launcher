(() => {
  const cfg = window.NSTWAR_CONFIG || {};
  let selectedServerIdx = 0;
  let playerName = localStorage.getItem("nstwar_player") || "nstplayer";
  let customConnectOverride = localStorage.getItem("nstwar_connect") || "";

  const $ = (id) => document.getElementById(id);

  function showToast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove("show"), 3200);
  }

  function runSplash() {
    const overlay = $("splashOverlay");
    const bar = $("splashBar");
    const status = $("splashStatus");
    overlay.classList.remove("hidden");
    bar.style.width = "10%";
    status.textContent = "Đang chuẩn bị dữ liệu...";

    const steps = [
      { t: 350, pct: "38%", text: "Đang kiểm tra tệp trò chơi..." },
      { t: 950, pct: "72%", text: "Đang đồng bộ trạng thái máy chủ NSTWAR..." },
      { t: 1550, pct: "100%", text: "Sẵn sàng vào đấu trường!" },
    ];

    steps.forEach((s) => {
      setTimeout(() => {
        bar.style.width = s.pct;
        status.textContent = s.text;
      }, s.t);
    });

    setTimeout(() => {
      overlay.classList.add("hidden");
    }, cfg.splashDurationMs || 2200);
  }

  function updateAccountUI() {
    const clean = (playerName || "Player").trim();
    $("accountName").textContent = clean;
    $("avatarLetter").textContent = clean.charAt(0).toUpperCase();
    $("playBtnSub").textContent = `ĐĂNG NHẬP: ${clean.toUpperCase()}`;
  }

  function renderServerList(serverStates) {
    const list = $("serverList");
    list.innerHTML = "";
    cfg.servers.forEach((srv, idx) => {
      const st = serverStates[idx] || { online: true, players: srv.demoOnlinePlayers || 0, max: srv.maxPlayers || 300 };
      const card = document.createElement("div");
      card.className = `glass-box server-card ${idx === selectedServerIdx ? "active" : ""}`;
      card.innerHTML = `
        <div class="server-card-left">
          <div class="server-icon"><img src="assets/logo.jpg" alt="NSTWAR" /></div>
          <div>
            <div class="server-name">${srv.name}</div>
            <div class="server-sub">${srv.subtitle}</div>
          </div>
        </div>
        <span class="status-pill ${st.online ? "" : "offline"}">
          <span class="dot"></span>
          ${st.online ? "ONLINE" : "OFFLINE"}
        </span>
      `;
      card.addEventListener("click", () => {
        selectedServerIdx = idx;
        renderServerList(serverStates);
        updateSelectedServerStats(st);
      });
      list.appendChild(card);
    });
  }

  function updateSelectedServerStats(st) {
    $("statPlayers").textContent = st.players;
    $("statMax").textContent = st.max;
    $("capacityChip").textContent = `${st.players}/${st.max}`;

    const line = $("panelStatusLine");
    line.classList.toggle("offline", !st.online);
    $("panelStatusText").textContent = st.online ? "Online" : "Offline";
    $("footerStatus").textContent = st.online ? "ONLINE" : "OFFLINE";
    $("footerStatus").style.color = st.online ? "var(--online)" : "var(--offline)";
  }

  async function fetchServerState(srv) {
    const code = (customConnectOverride && !customConnectOverride.includes(":"))
      ? customConnectOverride
      : srv.cfxCode;

    if (code) {
      try {
        const res = await fetch(`https://servers-frontend.fivem.net/api/servers/single/${encodeURIComponent(code)}`);
        if (res.ok) {
          const json = await res.json();
          const data = json.Data || {};
          return {
            online: true,
            players: data.clients ?? 0,
            max: data.sv_maxclients ?? srv.maxPlayers ?? 300,
          };
        }
      } catch (_) {
        // Fallback below
      }
    }

    // Demo fallback when no live cfxCode is configured yet
    return {
      online: true,
      players: srv.demoOnlinePlayers ?? 42,
      max: srv.maxPlayers ?? 300,
    };
  }

  async function refreshAllServers() {
    const states = await Promise.all(cfg.servers.map(fetchServerState));
    renderServerList(states);
    updateSelectedServerStats(states[selectedServerIdx] || states[0]);
  }

  function connectToServer() {
    const srv = cfg.servers[selectedServerIdx];
    const target = (customConnectOverride || srv.cfxCode || srv.connectAddress || "").trim();

    if (!target) {
      showToast("Chưa cấu hình IP/Cfx code! Bấm vào tài khoản góc trên phải để nhập.");
      $("accountModal").classList.add("open");
      return;
    }

    // Support both Cfx.re internal NUI invokeNative (inside FiveM ui.zip) and fivem:// protocol (desktop)
    if (typeof window.invokeNative === "function") {
      window.invokeNative("connectTo", target);
      showToast(`Đang kết nối vào ${srv.name}...`);
      return;
    }

    const connectUrl = target.includes(":")
      ? `fivem://connect/${target}`
      : `https://cfx.re/join/${target}`;

    showToast(`Đang khởi chạy ${srv.name} (${target})...`);
    window.location.href = connectUrl;
  }

  function init() {
    $("brandTitle").textContent = cfg.brandName || "NSTWAR";
    $("splashTitle").textContent = `Đang khởi động ${cfg.brandName || "NSTWAR"}`;
    $("seasonBadge").textContent = cfg.seasonBadge || "SEASON 2026";
    $("taglineText").textContent = cfg.tagline || "";
    $("statVersion").textContent = cfg.launcherVersion || "Ver 1.0.0";
    $("footerBrand").textContent = cfg.brandName || "NSTWAR";
    $("btnDiscord").href = cfg.links?.discord || "#";
    $("btnFacebook").href = cfg.links?.facebook || "#";

    updateAccountUI();
    runSplash();
    refreshAllServers();
    setInterval(refreshAllServers, 20000);

    $("btnPlay").addEventListener("click", connectToServer);
    $("btnReplaySplash").addEventListener("click", runSplash);
    $("btnClose").addEventListener("click", () => {
      if (typeof window.invokeNative === "function") {
        window.invokeNative("exit", "");
      } else {
        window.close();
        showToast("Đã gửi lệnh đóng Launcher.");
      }
    });

    $("btnAccount").addEventListener("click", () => {
      $("inputPlayerName").value = playerName;
      $("inputConnectAddr").value = customConnectOverride || cfg.servers[0]?.cfxCode || cfg.servers[0]?.connectAddress || "";
      $("accountModal").classList.add("open");
    });

    $("btnCancelModal").addEventListener("click", () => $("accountModal").classList.remove("open"));
    $("btnSaveModal").addEventListener("click", () => {
      playerName = $("inputPlayerName").value.trim() || "Player";
      customConnectOverride = $("inputConnectAddr").value.trim();
      localStorage.setItem("nstwar_player", playerName);
      localStorage.setItem("nstwar_connect", customConnectOverride);
      updateAccountUI();
      refreshAllServers();
      $("accountModal").classList.remove("open");
      showToast("Đã lưu thông tin Launcher!");
    });
  }

  window.addEventListener("DOMContentLoaded", init);
})();
