using System.Diagnostics;
using System.IO.Compression;
using System.Net.Http;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Win32;

namespace NSTWAR_Launcher;

static class Program
{
    [STAThread]
    static void Main()
    {
        ApplicationConfiguration.Initialize();
        Application.Run(new LauncherForm());
    }
}

public class LauncherForm : Form
{
    private readonly WebView2 _webView;
    private static readonly HttpClient _http = new() { Timeout = TimeSpan.FromMinutes(30) };

    public LauncherForm()
    {
        Text = "NSTWAR PVP Launcher";
        FormBorderStyle = FormBorderStyle.None;
        WindowState = FormWindowState.Maximized;
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(7, 4, 6);

        var iconPath = Path.Combine(AppContext.BaseDirectory, "ui", "assets", "logo.jpg");
        if (File.Exists(iconPath))
        {
            try
            {
                using var bmp = new Bitmap(iconPath);
                Icon = Icon.FromHandle(bmp.GetHicon());
            }
            catch { }
        }

        _webView = new WebView2
        {
            Dock = DockStyle.Fill,
            DefaultBackgroundColor = Color.FromArgb(7, 4, 6),
        };
        Controls.Add(_webView);

        Load += async (_, _) => await InitWebViewAsync();
    }

    private async Task InitWebViewAsync()
    {
        try
        {
            var userDataDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "NSTWAR_Launcher",
                "WebView2"
            );
            Directory.CreateDirectory(userDataDir);

            var env = await CoreWebView2Environment.CreateAsync(null, userDataDir);
            await _webView.EnsureCoreWebView2Async(env);

            var settings = _webView.CoreWebView2.Settings;
            settings.AreDefaultContextMenusEnabled = false;
            settings.AreDevToolsEnabled = false;
            settings.IsStatusBarEnabled = false;
            settings.IsZoomControlEnabled = false;

            var uiDir = Path.Combine(AppContext.BaseDirectory, "ui");
            _webView.CoreWebView2.SetVirtualHostNameToFolderMapping(
                "nstwar.local",
                uiDir,
                CoreWebView2HostResourceAccessKind.Allow
            );

            _webView.CoreWebView2.WebMessageReceived += OnWebMessageReceived;
            _webView.CoreWebView2.Navigate("https://nstwar.local/index.html");
        }
        catch (Exception ex)
        {
            MessageBox.Show(
                $"Không thể khởi tạo giao diện NSTWAR Launcher.\nVui lòng đảm bảo máy đã cài Microsoft Edge WebView2 Runtime.\n\nChi tiết: {ex.Message}",
                "NSTWAR Launcher",
                MessageBoxButtons.OK,
                MessageBoxIcon.Error
            );
            Close();
        }
    }

    private void SendToUI(object payload)
    {
        if (InvokeRequired)
        {
            BeginInvoke(() => SendToUI(payload));
            return;
        }
        try
        {
            var json = JsonSerializer.Serialize(payload);
            _webView.CoreWebView2?.PostWebMessageAsJson(json);
        }
        catch { }
    }

    private bool IsClientDataInstalled(string clientDir)
    {
        return File.Exists(Path.Combine(clientDir, "NSTWAR.app", "CoreRT.dll"))
            || File.Exists(Path.Combine(clientDir, "FiveM.app", "CoreRT.dll"));
    }

    private async Task EnsureClientDataAsync(string dataPackUrl)
    {
        var clientDir = Path.Combine(AppContext.BaseDirectory, "client");
        Directory.CreateDirectory(clientDir);

        if (IsClientDataInstalled(clientDir))
        {
            SendToUI(new { type = "downloadProgress", pct = 100, text = "Dữ liệu NSTWAR PVP đã sẵn sàng!" });
            await Task.Delay(350);
            SendToUI(new { type = "dataReady" });
            return;
        }

        if (string.IsNullOrWhiteSpace(dataPackUrl))
        {
            SendToUI(new { type = "dataReady" });
            return;
        }

        var tempZip = Path.Combine(clientDir, "_nstwar_data_download.zip");
        try
        {
            SendToUI(new { type = "downloadProgress", pct = 2, text = "Đang kết nối máy chủ tải dữ liệu NSTWAR PVP..." });

            using var req = new HttpRequestMessage(HttpMethod.Get, dataPackUrl);
            req.Headers.UserAgent.ParseAdd("NSTWAR-Launcher/1.0");

            using var resp = await _http.SendAsync(req, HttpCompletionOption.ResponseHeadersRead);
            resp.EnsureSuccessStatusCode();

            var totalBytes = resp.Content.Headers.ContentLength ?? -1L;
            await using var stream = await resp.Content.ReadAsStreamAsync();
            await using (var fs = new FileStream(tempZip, FileMode.Create, FileAccess.Write, FileShare.None, 131072, true))
            {
                var buffer = new byte[131072];
                long readTotal = 0;
                var sw = Stopwatch.StartNew();
                long lastReportMs = 0;

                int bytesRead;
                while ((bytesRead = await stream.ReadAsync(buffer)) > 0)
                {
                    await fs.WriteAsync(buffer.AsMemory(0, bytesRead));
                    readTotal += bytesRead;

                    if (sw.ElapsedMilliseconds - lastReportMs >= 200)
                    {
                        lastReportMs = sw.ElapsedMilliseconds;
                        var mbRead = readTotal / 1048576.0;
                        var speed = sw.Elapsed.TotalSeconds > 0.1 ? mbRead / sw.Elapsed.TotalSeconds : 0;

                        if (totalBytes > 0)
                        {
                            var mbTotal = totalBytes / 1048576.0;
                            var pct = Math.Min(92, (int)Math.Round(readTotal * 92.0 / totalBytes));
                            SendToUI(new
                            {
                                type = "downloadProgress",
                                pct,
                                text = $"Đang tải dữ liệu NSTWAR PVP: {mbRead:F1}/{mbTotal:F1} MB ({pct}% • {speed:F1} MB/s)"
                            });
                        }
                        else
                        {
                            SendToUI(new
                            {
                                type = "downloadProgress",
                                pct = 50,
                                text = $"Đang tải dữ liệu NSTWAR PVP: {mbRead:F1} MB ({speed:F1} MB/s)"
                            });
                        }
                    }
                }
            }

            SendToUI(new { type = "downloadProgress", pct = 95, text = "Đang giải nén dữ liệu NSTWAR PVP..." });
            await Task.Run(() => ZipFile.ExtractToDirectory(tempZip, clientDir, overwriteFiles: true));

            if (File.Exists(tempZip)) File.Delete(tempZip);

            SendToUI(new { type = "downloadProgress", pct = 100, text = "Cài đặt dữ liệu NSTWAR PVP hoàn tất!" });
            await Task.Delay(400);
            SendToUI(new { type = "dataReady" });
        }
        catch (Exception ex)
        {
            if (File.Exists(tempZip))
            {
                try { File.Delete(tempZip); } catch { }
            }
            SendToUI(new
            {
                type = "downloadError",
                text = $"Chưa tải được gói dữ liệu tự động ({ex.Message}). Đang mở giao diện..."
            });
            await Task.Delay(1800);
            SendToUI(new { type = "dataReady" });
        }
    }

    private void OnWebMessageReceived(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        try
        {
            using var doc = JsonDocument.Parse(e.WebMessageAsJson);
            var root = doc.RootElement;
            var action = root.GetProperty("action").GetString();

            if (action == "checkData")
            {
                var url = root.TryGetProperty("dataPackUrl", out var u) ? (u.GetString() ?? "") : "";
                _ = EnsureClientDataAsync(url);
            }
            else if (action == "close")
            {
                Close();
            }
            else if (action == "minimize")
            {
                WindowState = FormWindowState.Minimized;
            }
            else if (action == "openExternal" && root.TryGetProperty("url", out var urlEl))
            {
                var url = urlEl.GetString();
                if (!string.IsNullOrWhiteSpace(url) &&
                    (url.StartsWith("https://") || url.StartsWith("http://")))
                {
                    Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
                }
            }
            else if (action == "connect" && root.TryGetProperty("target", out var targetEl))
            {
                var target = targetEl.GetString()?.Trim();
                if (!string.IsNullOrWhiteSpace(target))
                {
                    var bundledClient = Path.Combine(AppContext.BaseDirectory, "client", "NSTWAR.exe");
                    var fallbackLocalClient = @"D:\NSTWAR_Client\NSTWAR.exe";
                    var clientExe = File.Exists(bundledClient)
                        ? bundledClient
                        : (File.Exists(fallbackLocalClient) ? fallbackLocalClient : null);

                    if (clientExe != null)
                    {
                        try
                        {
                            using var key = Registry.CurrentUser.CreateSubKey(@"Software\Classes\nstwar");
                            key.SetValue("", "URL:NSTWAR Protocol");
                            key.SetValue("URL Protocol", "");
                            using var cmdKey = key.CreateSubKey(@"shell\open\command");
                            cmdKey.SetValue("", $"\"{clientExe}\" \"%1\"");
                        }
                        catch { }

                        var uri = target.Contains(':')
                            ? $"nstwar://connect/{target}"
                            : $"nstwar://connect/cfx.re/join/{target}";

                        LaunchViaDesktopShell(uri);
                        WindowState = FormWindowState.Minimized;
                    }
                    else
                    {
                        var uri = target.Contains(':')
                            ? $"fivem://connect/{target}"
                            : $"fivem://connect/cfx.re/join/{target}";

                        LaunchViaDesktopShell(uri);
                        WindowState = FormWindowState.Minimized;
                    }
                }
            }
        }
        catch (Exception ex)
        {
            MessageBox.Show($"Lỗi xử lý lệnh: {ex.Message}", "NSTWAR Launcher");
        }
    }

    private static void LaunchViaDesktopShell(string uri)
    {
        // Execute via the real desktop Explorer COM server (Shell.Application) so FiveM sees genuine Windows Shell parent
        try
        {
            var shellType = Type.GetTypeFromProgID("Shell.Application");
            if (shellType != null)
            {
                dynamic? shell = Activator.CreateInstance(shellType);
                shell?.ShellExecute(uri, "", "", "open", 1);
                return;
            }
        }
        catch { }

        Process.Start(new ProcessStartInfo(uri) { UseShellExecute = true });
    }
}
