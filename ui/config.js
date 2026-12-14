/**
 * Cấu hình server NSTWAR Launcher
 * Chỉ cần sửa các giá trị bên dưới — giao diện sẽ tự động cập nhật.
 */
window.NSTWAR_CONFIG = {
  brandName: "NSTWAR PVP",
  seasonBadge: "SEASON 2026 • GTA5VN",
  tagline: "No Rules, Just PvP — Play · Fight · Win.",
  launcherVersion: "Ver 1.0.0",

  // Chọn 1 trong 2 cách kết nối:
  // 1) Dùng mã Cfx.re (VD: "abcdef" từ cfx.re/join/abcdef) -> lấy được số người chơi realtime không bị chặn CORS
  // 2) Hoặc điền trực tiếp ip:port (VD: "123.45.67.89:30120")
  servers: [
    {
      id: "main-pvp",
      name: "NSTWAR | PvP",
      subtitle: "Máy chủ chính thức",
      cfxCode: "",            // Khi lên VPS, điền mã cfx.re vào đây (VD: "q8x9z2")
      connectAddress: "127.0.0.1:30120", // Đang đặt mặc định cho server chạy máy nhà
      maxPlayers: 300,
      demoOnlinePlayers: 42,  // Số hiển thị tạm khi chưa điền IP/cfxCode
    },
  ],

  links: {
    discord: "https://discord.gg/pgwE6XHtY",
  },

  // Cấu hình Supabase Auth (miễn phí 50,000 user/tháng, tự gửi mã OTP 6 số về Gmail)
  // Tạo project tại https://supabase.com -> Project Settings -> API -> copy URL & anon key dán vào đây:
  auth: {
    requireLogin: true,
    supabaseUrl: "https://wrukrbempbmyazcrvkan.supabase.co",
    supabaseAnonKey: "sb_publishable_GEAZlve-LDtHSgUxTj793A_G618LbLq",
  },

  // Link tải trực tiếp gói dữ liệu client (tự tải + giải nén ngay trên màn hình Splash Đỏ - Đen của Launcher)
  dataPackUrl: "https://github.com/tungadminn/nstwar-launcher/releases/download/v1.0/nstwar-data.zip",

  // Thời gian hiện màn hình Splash (ms)
  splashDurationMs: 2200,
};
