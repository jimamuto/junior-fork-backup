using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Windows.Forms;

class Launcher
{
    [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr window, int command);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr window);

    static void Focus(IntPtr window)
    {
        if (IsIconic(window)) ShowWindowAsync(window, 9); // SW_RESTORE
        SetForegroundWindow(window);
    }

    static void Main(string[] args)
    {
        try
        {
            var directory = AppDomain.CurrentDomain.BaseDirectory;
            var exe = Path.Combine(directory, "bolty-native.exe");
            foreach (var process in Process.GetProcessesByName("bolty-native"))
            {
                if (process.MainWindowHandle != IntPtr.Zero &&
                    String.Equals(process.MainModule.FileName, exe, StringComparison.OrdinalIgnoreCase))
                {
                    Focus(process.MainWindowHandle);
                    return;
                }
            }

            var script = Path.GetFullPath(Path.Combine(directory, @"..\..\..\..\windows-local\launch.mjs"));
            var info = new ProcessStartInfo(args[0], "\"" + script + "\" --services-only")
            {
                CreateNoWindow = true,
                UseShellExecute = false
            };
            using (var services = Process.Start(info))
            {
                services.WaitForExit();
                if (services.ExitCode != 0)
                    throw new Exception("Check Docker Desktop and your local Bolty installation.");
            }
            Environment.SetEnvironmentVariable("BOLTY_PROFILE", Environment.CurrentDirectory);
            var app = Process.Start(exe);
            app.WaitForInputIdle(15000);
            app.Refresh();
            if (app.MainWindowHandle != IntPtr.Zero) Focus(app.MainWindowHandle);
        }
        catch (Exception error)
        {
            MessageBox.Show(error.Message, "Bolty");
        }
    }
}
