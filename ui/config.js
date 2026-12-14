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
    discord: "https://discord.gg/nstwar",
    facebook: "https://facebook.com/nstwar",
  },

  // Thời gian hiện màn hình Splash (ms)
  splashDurationMs: 2200,
};
