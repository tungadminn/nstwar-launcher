using System.Diagnostics;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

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

    private void OnWebMessageReceived(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        try
        {
            using var doc = JsonDocument.Parse(e.WebMessageAsJson);
            var root = doc.RootElement;
            var action = root.GetProperty("action").GetString();

            if (action == "close")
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
                    var uri = target.Contains(':')
                        ? $"fivem://connect/{target}"
                        : $"fivem://connect/cfx.re/join/{target}";

                    Process.Start(new ProcessStartInfo(uri) { UseShellExecute = true });
                }
            }
        }
        catch (Exception ex)
        {
            MessageBox.Show($"Lỗi xử lý lệnh: {ex.Message}", "NSTWAR Launcher");
        }
    }
}
