using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using Microsoft.Win32;

namespace DeskTycoonSetup
{
    internal sealed class SetupError : InvalidOperationException
    {
        internal SetupError(string code, string reason) : base("[DT-" + code + "] " + reason) { }

        internal static string Explain(Exception error)
        {
            if (error is SetupError) return error.Message;
            if (error is IOException || error is UnauthorizedAccessException)
                return "[DT-I104] 无法读写安装文件。请检查目录权限、空间和文件占用情况。\n" + error.Message;
            if (error is ArgumentException || error is NotSupportedException)
                return "[DT-I101] 路径无效。请选择本机可写的文件夹。\n" + error.Message;
            return "[DT-I108] 安装向导遇到错误，请重新打开或重新下载安装包。\n" + error.Message;
        }
    }
    internal sealed class Options
    {
        internal string Target;
        internal string Data;
        internal string Source;
        internal bool Desktop = true, Menu = false, Startup = false;
    }
    internal sealed class Package
    {
        internal const string Game = "desk-tycoon.exe";
        internal const string Registration = @"Software\HeGuanhao\DeskTycoon\" + Build.ProfileId;
        internal string Previous, Target, Data;
        internal Version Version;
        internal bool Installed { get { return Previous != null; } }

        [DllImport("msi.dll", CharSet = CharSet.Unicode)]
        static extern uint MsiInstallProduct(string path, string options);
        [DllImport("msi.dll", CharSet = CharSet.Unicode)]
        static extern uint MsiConfigureProductEx(string product, int level, int state, string options);
        [DllImport("msi.dll")]
        static extern uint MsiSetInternalUI(uint level, IntPtr window);
        [DllImport("msi.dll", CharSet = CharSet.Unicode)]
        static extern uint MsiEnableLog(uint mode, string path, uint attributes);

        internal Options Read()
        {
            var result = new Options();
            using (var key = Registry.CurrentUser.OpenSubKey(Registration))
            {
                string code = key == null ? null : key.GetValue("ProductCode") as string;
                Guid guid;
                if (Guid.TryParse(code, out guid))
                {
                    Previous = guid.ToString("B").ToUpperInvariant();
                    Target = result.Target = Profile.Folder(key.GetValue("InstallLocation") as string);
                    Data = result.Data = Profile.Folder(key.GetValue("DataDirectory") as string);
                    result.Desktop = key.GetValue("DesktopLink") != null;
                    result.Menu = key.GetValue("MenuLink") != null;
                    result.Startup = key.GetValue("AutoRun") != null;
                    Version.TryParse(key.GetValue("Version") as string, out Version);
                }
            }
            if (!Installed)
            {
                string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
                result.Target = Profile.InstallPath(Path.Combine(local, "Programs"));
                result.Data = Profile.DataPath(result.Target);
            }
            return result;
        }

        static void EnsureStopped(string target, string source, string data)
        {
            // The machine can also be running a separate portable copy on a
            // different port. Only guard this installation and import source.
            var paths = new System.Collections.Generic.HashSet<string>(StringComparer.OrdinalIgnoreCase);
            paths.Add(target);
            foreach (string path in new [] { data, source })
            {
                if (String.IsNullOrWhiteSpace(path)) continue;
                string folder = Profile.Folder(path);
                paths.Add(folder);
                if (Profile.Same(Path.GetFileName(folder), "desk-tycoon-data") || Profile.Same(Path.GetFileName(folder), "gongwei-data"))
                    paths.Add(Path.GetDirectoryName(folder));
            }
            foreach (var proc in Process.GetProcessesByName(Path.GetFileNameWithoutExtension(Game)))
            {
                using (proc)
                {
                    string folder;
                    try
                    {
                        if (proc.HasExited) continue;
                        folder = Path.GetDirectoryName(proc.MainModule.FileName);
                    }
                    catch (System.ComponentModel.Win32Exception) { continue; }
                    catch (InvalidOperationException) { continue; }
                    if (paths.Contains(folder))
                        throw new SetupError("I102", "要操作的工位大亨仍在运行。请先在通知区域右键游戏图标，选择「保存并退出」，再重试。");
                }
            }
            // Confirm write access in case an elevated process wasn't visible.
            var game = Path.Combine(target, Game);
            if (File.Exists(game))
                using (File.Open(game, FileMode.Open, FileAccess.ReadWrite, FileShare.None)) { }
        }
        internal void Validate(Options o)
        {
            o.Target = Profile.Folder(o.Target);
            o.Data = Profile.Folder(o.Data);
            if (!Profile.Same(o.Data, Profile.DataPath(o.Target)))
                throw new SetupError("I101", "游戏数据必须在安装位置下的 desk-tycoon-data 目录。");
            if (Installed)
            {
                if (!Profile.Same(o.Target, Target) || !Profile.Same(o.Data, Data))
                    throw new SetupError("I101", "覆盖安装会沿用当前目录。如需换位置，请先卸载，再把安装包放进原安装目录运行，确认复制保留下来的存档。");
                if (Version != null && Version > new Version(Build.Number))
                    throw new SetupError("I106", "这台电脑已经安装了更新的版本。");
            }
            else
            {
                foreach (string name in new[] { Game, Game + ".bak", "desk-tycoon.install", "快速开始.txt", "Three.js-LICENSE.txt" })
                    if (File.Exists(Path.Combine(o.Target, name)))
                        throw new SetupError("I101", "目标位置已有程序文件。请另选一个安装位置，原版会保留。将安装包放在旧 EXE 旁运行可自动识别旧存档。");
            }
            EnsureStopped(o.Target, o.Source, o.Data);
            // Check write access before migrating any files.
            Profile.CheckWritable(o.Target);
        }
        static string Flag(bool enabled) { return enabled ? "1" : "0"; }
        static void Check(uint code, string log)
        {
            if (code == 0 || code == 3010) return;
            string reason = code == 1618 ? "另一个安装任务正在运行，请等它完成。" :
                code == 1625 ? "系统策略阻止了安装，请联系电脑管理员。" :
                code == 1605 ? "Windows 找不到已安装的产品。请从系统应用管理中检查。" :
                "请检查所选路径、磁盘空间和文件夹权限。";
            throw new SetupError("I105", "Windows Installer 返回 " + code + "。" + reason +
                (File.Exists(log) ? "\n安装日志保存在 " + log : ""));
        }
        static void Run(bool remove, string product, string properties, string data)
        {
            string work = Path.Combine(Path.GetTempPath(), "DeskTycoon-" + Guid.NewGuid().ToString("N"));
            Directory.CreateDirectory(work);
            string bundle = Path.Combine(work, "DeskTycoon.msi");
            string logs = Path.Combine(data, "Logs");
            Profile.CheckWritable(logs);
            string log = Path.Combine(logs, "installer-" + Guid.NewGuid().ToString("N").Substring(0,8) + ".log");
            bool done = false;
            var previous = MsiSetInternalUI(2, IntPtr.Zero);
            try
            {
                MsiEnableLog(0x1fff, log, 0);
                if (remove)
                {
                    // INSTALLSTATE_ABSENT. Windows also exposes this product directly in Apps.
                    Check(MsiConfigureProductEx(product, 0, 2, "REBOOT=ReallySuppress"), log);
                }
                else
                {
                    using (Stream src = Assembly.GetExecutingAssembly().GetManifestResourceStream("DeskTycoon.msi"))
                    using (var dest = new FileStream(bundle, FileMode.CreateNew, FileAccess.Write, FileShare.None))
                        src.CopyTo(dest);
                    Check(MsiInstallProduct(bundle, properties), log);
                }
                done = true;
            }
            finally
            {
                MsiEnableLog(0, null, 0);
                MsiSetInternalUI(previous, IntPtr.Zero);
                try
                {
                    if (File.Exists(bundle)) File.Delete(bundle);
                    if (done && File.Exists(log)) File.Delete(log);
                    if (Directory.GetFileSystemEntries(work).Length == 0) Directory.Delete(work, false);
                }
                catch (IOException) { }
                catch (UnauthorizedAccessException) { }
            }
        }
        internal Profile Install(Options o)
        {
            Validate(o);
            var profile = new Profile { DirectoryName = o.Data, Legacy = o.Source };
            try { profile.Prepare(); }
            catch (SetupError) { throw; }
            catch (Exception err)
            {
                throw new SetupError("I103", "无法备份或导入旧数据。已保留原文件。请检查路径和可用空间。\n" + err.Message);
            }
            var properties = "REBOOT=ReallySuppress INSTALLFOLDER=\"" + o.Target + "\" PROFILEDIR=\"" + o.Data +
                "\" DESKTOPLINK=" + Flag(o.Desktop) + " MENULINK=" + Flag(o.Menu) + " AUTORUN=" + Flag(o.Startup);
            if (String.Equals(Previous, Build.ProductId, StringComparison.OrdinalIgnoreCase))
                properties += " REINSTALL=ALL REINSTALLMODE=vomus";
            Run(false, null, properties, o.Data);
            profile.Complete();
            return profile;
        }
        internal void Uninstall()
        {
            if (!Installed) throw new SetupError("I105", "未找到已安装的工位大亨。");
            EnsureStopped(Target, null, Data);
            Run(true, Previous, null, Data);
        }
    }
}
