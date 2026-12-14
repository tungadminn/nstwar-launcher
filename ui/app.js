(() => {
  const cfg = window.NSTWAR_CONFIG || {};
  const authCfg = cfg.auth || {};
  let selectedServerIdx = 0;
  let customConnectOverride = localStorage.getItem("nstwar_connect") || "";
  let session = null;
  let pendingReg = null; // { username, email, password, demoOtp }

  try {
    session = JSON.parse(localStorage.getItem("nstwar_session") || "null");
  } catch (_) {
    session = null;
  }

  const $ = (id) => document.getElementById(id);

  function hasLiveSupabase() {
    return Boolean(authCfg.supabaseUrl && authCfg.supabaseAnonKey);
  }

  function showToast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove("show"), 4200);
  }

  function saveSession(newSession) {
    session = newSession;
    if (session) {
      localStorage.setItem("nstwar_session", JSON.stringify(session));
    } else {
      localStorage.removeItem("nstwar_session");
    }
    updateAccountUI();
  }

  function runSplash() {
    const overlay = $("splashOverlay");
    const bar = $("splashBar");
    const status = $("splashStatus");
    overlay.classList.remove("hidden");
    bar.style.width = "8%";
    status.textContent = "Đang kiểm tra dữ liệu NSTWAR PVP...";

    // Inside NSTWAR_Launcher.exe -> let C# download & extract data pack with live % progress
    if (window.chrome && window.chrome.webview) {
      window.chrome.webview.postMessage({
        action: "checkData",
        dataPackUrl: cfg.dataPackUrl || "",
      });
      return;
    }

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

  if (window.chrome && window.chrome.webview) {
    window.chrome.webview.addEventListener("message", (event) => {
      const msg = event.data || {};
      if (msg.type === "downloadProgress") {
        $("splashOverlay").classList.remove("hidden");
        $("splashBar").style.width = `${msg.pct ?? 0}%`;
        $("splashStatus").textContent = msg.text || "Đang tải dữ liệu NSTWAR PVP...";
      } else if (msg.type === "downloadError") {
        $("splashStatus").textContent = msg.text || "Lỗi tải dữ liệu.";
      } else if (msg.type === "dataReady") {
        $("splashBar").style.width = "100%";
        setTimeout(() => $("splashOverlay").classList.add("hidden"), 250);
      }
    });
  }

  function updateAccountUI() {
    if (session && session.username) {
      const clean = session.username.trim();
      $("accountName").textContent = clean;
      $("avatarLetter").textContent = clean.charAt(0).toUpperCase();
      document.querySelector(".account-status").textContent = "ĐÃ ĐĂNG NHẬP";
      $("playBtnSub").textContent = `ĐĂNG NHẬP: ${clean.toUpperCase()}`;
      document.querySelector(".play-btn-main").textContent = "CHƠI NGAY";
    } else {
      $("accountName").textContent = "Đăng nhập";
      $("avatarLetter").textContent = "?";
      document.querySelector(".account-status").textContent = "CHƯA ĐĂNG NHẬP";
      $("playBtnSub").textContent = "YÊU CẦU TÀI KHOẢN NSTWAR";
      document.querySelector(".play-btn-main").textContent = "ĐĂNG NHẬP ĐỂ CHƠI";
    }
  }

  /* ==================== AUTH MODAL VIEWS ==================== */
  function setAuthView(mode) {
    $("formLogin").classList.toggle("hidden", mode !== "login");
    $("formRegister").classList.toggle("hidden", mode !== "register");
    $("formOtp").classList.toggle("hidden", mode !== "otp");
    $("accountView").classList.toggle("hidden", mode !== "account");
    $("authTabs").classList.toggle("hidden", mode === "otp" || mode === "account");

    $("tabLogin").classList.toggle("active", mode === "login");
    $("tabRegister").classList.toggle("active", mode === "register");

    $("loginError").textContent = "";
    $("regError").textContent = "";
    $("otpError").textContent = "";

    if (mode === "login") $("authSubtitle").textContent = "Đăng nhập tài khoản NSTWAR";
    if (mode === "register") $("authSubtitle").textContent = "Tạo tài khoản & nhận mã OTP qua Gmail";
    if (mode === "otp") $("authSubtitle").textContent = "Xác thực mã OTP từ Gmail";
    if (mode === "account") {
      $("authSubtitle").textContent = "Quản lý tài khoản & địa chỉ kết nối";
      $("loggedNameView").textContent = session?.username || "";
      $("loggedEmailView").textContent = session?.email || "";
      $("inputConnectAddr").value = customConnectOverride || cfg.servers[0]?.cfxCode || cfg.servers[0]?.connectAddress || "";
    }
  }

  function openAuthModal(defaultMode) {
    setAuthView(session ? "account" : (defaultMode || "login"));
    $("authModal").classList.add("open");
  }

  function closeAuthModal() {
    $("authModal").classList.remove("open");
  }

  /* ==================== SUPABASE AUTH REST CALLS ==================== */
  async function supabaseRequest(endpoint, body) {
    const base = authCfg.supabaseUrl.replace(/\/$/, "");
    const headers = {
      "Content-Type": "application/json",
      apikey: authCfg.supabaseAnonKey,
    };
    if (!authCfg.supabaseAnonKey.startsWith("sb_publishable_")) {
      headers.Authorization = `Bearer ${authCfg.supabaseAnonKey}`;
    }
    const res = await fetch(`${base}${endpoint}`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.msg || data.error_description || data.message || "Lỗi xác thực máy chủ");
    }
    return data;
  }

  async function handleLoginSubmit(e) {
    e.preventDefault();
    const email = $("loginEmail").value.trim().toLowerCase();
    const password = $("loginPassword").value;
    $("loginError").textContent = "";

    if (hasLiveSupabase()) {
      $("btnSubmitLogin").disabled = true;
      $("btnSubmitLogin").textContent = "Đang đăng nhập...";
      try {
        const data = await supabaseRequest("/auth/v1/token?grant_type=password", { email, password });
        const username = data.user?.user_metadata?.username || email.split("@")[0];
        saveSession({ username, email, accessToken: data.access_token });
        closeAuthModal();
        showToast(`Chào mừng trở lại, ${username}!`);
      } catch (err) {
        $("loginError").textContent = err.message;
      } finally {
        $("btnSubmitLogin").disabled = false;
        $("btnSubmitLogin").textContent = "Đăng nhập";
      }
      return;
    }

    // Demo local account fallback (before Supabase keys are configured)
    const users = JSON.parse(localStorage.getItem("nstwar_demo_users") || "{}");
    const user = users[email];
    if (!user || user.password !== password) {
      $("loginError").textContent = "Sai Gmail hoặc mật khẩu (hoặc chưa đăng ký tài khoản).";
      return;
    }
    saveSession({ username: user.username, email });
    closeAuthModal();
    showToast(`Đăng nhập thành công: ${user.username}!`);
  }

  async function handleRegisterSubmit(e) {
    e.preventDefault();
    const username = $("regUsername").value.trim();
    const email = $("regEmail").value.trim().toLowerCase();
    const password = $("regPassword").value;
    $("regError").textContent = "";

    if (hasLiveSupabase()) {
      $("btnSubmitRegister").disabled = true;
      $("btnSubmitRegister").textContent = "Đang gửi mã OTP về Gmail...";
      try {
        await supabaseRequest("/auth/v1/signup", {
          email,
          password,
          data: { username },
        });
        pendingReg = { username, email, password };
        $("otpEmailTarget").textContent = email;
        $("otpCode").value = "";
        setAuthView("otp");
        showToast(`Đã gửi mã OTP về ${email}!`);
      } catch (err) {
        $("regError").textContent = err.message;
      } finally {
        $("btnSubmitRegister").disabled = false;
        $("btnSubmitRegister").textContent = "Gửi mã xác thực về Gmail";
      }
      return;
    }

    // Demo OTP mode so user can test full flow before adding Supabase keys
    const demoOtp = String(Math.floor(100000 + Math.random() * 900000));
    pendingReg = { username, email, password, demoOtp };
    $("otpEmailTarget").textContent = email;
    $("otpCode").value = "";
    setAuthView("otp");
    showToast(`[Chế độ Test] Mã OTP của bạn là: ${demoOtp} (gắn Supabase để gửi Gmail thật)`);
  }

  async function handleOtpSubmit(e) {
    e.preventDefault();
    const token = $("otpCode").value.trim();
    $("otpError").textContent = "";
    if (!pendingReg) return;

    if (hasLiveSupabase()) {
      $("btnSubmitOtp").disabled = true;
      $("btnSubmitOtp").textContent = "Đang kiểm tra mã OTP...";
      try {
        const data = await supabaseRequest("/auth/v1/verify", {
          type: "signup",
          email: pendingReg.email,
          token,
        });
        saveSession({
          username: pendingReg.username,
          email: pendingReg.email,
          accessToken: data.access_token || "",
        });
        pendingReg = null;
        closeAuthModal();
        showToast("Xác thực Gmail thành công! Chào mừng đến NSTWAR PVP.");
      } catch (err) {
        $("otpError").textContent = "Mã OTP không đúng hoặc đã hết hạn.";
      } finally {
        $("btnSubmitOtp").disabled = false;
        $("btnSubmitOtp").textContent = "Xác nhận & Hoàn tất";
      }
      return;
    }

    if (token !== pendingReg.demoOtp) {
      $("otpError").textContent = `Mã OTP chưa đúng! (Mã test là ${pendingReg.demoOtp})`;
      return;
    }
    const users = JSON.parse(localStorage.getItem("nstwar_demo_users") || "{}");
    users[pendingReg.email] = { username: pendingReg.username, password: pendingReg.password };
    localStorage.setItem("nstwar_demo_users", JSON.stringify(users));
    saveSession({ username: pendingReg.username, email: pendingReg.email });
    pendingReg = null;
    closeAuthModal();
    showToast("Đăng ký & xác thực thành công!");
  }

  /* ==================== SERVER STATUS & PLAY ==================== */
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
      } catch (_) {}
    }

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
    if (authCfg.requireLogin && !session) {
      showToast("Vui lòng đăng nhập tài khoản NSTWAR trước khi vào game!");
      openAuthModal("login");
      return;
    }

    const srv = cfg.servers[selectedServerIdx];
    const target = (customConnectOverride || srv.cfxCode || srv.connectAddress || "").trim();

    if (!target) {
      showToast("Chưa cấu hình địa chỉ Server!");
      openAuthModal("account");
      return;
    }

    if (window.chrome && window.chrome.webview) {
      window.chrome.webview.postMessage({ action: "connect", target });
      showToast(`Đang khởi chạy ${srv.name} (${target})...`);
      return;
    }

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
    if ($("btnDiscord")) {
      const discordUrl = cfg.links?.discord || "#";
      $("btnDiscord").href = discordUrl;
      $("btnDiscord").addEventListener("click", (e) => {
        if (window.chrome && window.chrome.webview && discordUrl.startsWith("http")) {
          e.preventDefault();
          window.chrome.webview.postMessage({ action: "openExternal", url: discordUrl });
        }
      });
    }

    updateAccountUI();
    runSplash();
    refreshAllServers();
    setInterval(refreshAllServers, 20000);

    $("btnPlay").addEventListener("click", connectToServer);
    $("btnReplaySplash").addEventListener("click", runSplash);
    $("btnClose").addEventListener("click", () => {
      if (window.chrome && window.chrome.webview) {
        window.chrome.webview.postMessage({ action: "close" });
      } else if (typeof window.invokeNative === "function") {
        window.invokeNative("exit", "");
      } else {
        window.close();
        showToast("Đã gửi lệnh đóng Launcher.");
      }
    });

    $("btnAccount").addEventListener("click", () => openAuthModal("login"));
    $("btnCloseAuth").addEventListener("click", closeAuthModal);
    $("tabLogin").addEventListener("click", () => setAuthView("login"));
    $("tabRegister").addEventListener("click", () => setAuthView("register"));
    $("btnBackToRegister").addEventListener("click", () => setAuthView("register"));

    $("formLogin").addEventListener("submit", handleLoginSubmit);
    $("formRegister").addEventListener("submit", handleRegisterSubmit);
    $("formOtp").addEventListener("submit", handleOtpSubmit);

    if ($("btnCheckEmailConfirmed")) {
      $("btnCheckEmailConfirmed").addEventListener("click", async () => {
        if (!pendingReg || !hasLiveSupabase()) return;
        $("otpError").textContent = "";
        $("btnCheckEmailConfirmed").disabled = true;
        $("btnCheckEmailConfirmed").textContent = "Đang kiểm tra xác nhận Gmail...";
        try {
          const data = await supabaseRequest("/auth/v1/token?grant_type=password", {
            email: pendingReg.email,
            password: pendingReg.password,
          });
          saveSession({
            username: pendingReg.username,
            email: pendingReg.email,
            accessToken: data.access_token || "",
          });
          pendingReg = null;
          closeAuthModal();
          showToast("Xác thực Gmail thành công! Chào mừng đến NSTWAR PVP.");
        } catch (err) {
          $("otpError").textContent = "Chưa thấy xác nhận! Hãy mở Gmail bấm nút Confirm your mail rồi thử lại.";
        } finally {
          $("btnCheckEmailConfirmed").disabled = false;
          $("btnCheckEmailConfirmed").textContent = "Đã bấm link trong Gmail → Đăng nhập";
        }
      });
    }

    $("btnLogout").addEventListener("click", () => {
      saveSession(null);
      setAuthView("login");
      showToast("Đã đăng xuất tài khoản.");
    });

    $("btnSaveServer").addEventListener("click", () => {
      customConnectOverride = $("inputConnectAddr").value.trim();
      localStorage.setItem("nstwar_connect", customConnectOverride);
      refreshAllServers();
      closeAuthModal();
      showToast("Đã lưu địa chỉ server!");
    });
  }

  window.addEventListener("DOMContentLoaded", init);
})();
