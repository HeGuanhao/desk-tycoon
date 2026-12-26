using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Text.RegularExpressions;

namespace DeskTycoonSetup
{
    // Legacy copies stay intact. Only bring over files the game understands.
    // A conflicting room number must never replace a newer local game.
    internal sealed class Profile
    {
        internal string DirectoryName;
        internal string Legacy;
        internal string Backup;
        internal int Imported, Conflicts, Rooms;
        internal const string Managed = ".desk-tycoon-profile";

        internal const string GameFolder = "工位大亨";
        internal static string InstallPath(string parent)
        {
            string path = (parent ?? "").Trim().Trim('"');
            if (!Regex.IsMatch(path, @"^[a-zA-Z]:[\\/]"))
                throw new SetupError("I101", "请选择本机磁盘上的安装位置。");
            if (!Same(Path.GetFileName(path.TrimEnd('\\', '/')), GameFolder))
                path = Path.Combine(path, GameFolder);
            return Folder(path);
        }
        internal static string DataPath(string target)
        {
            return Folder(Path.Combine(target, "desk-tycoon-data"));
        }

        internal static void CheckWritable(string path)
        {
            Directory.CreateDirectory(path);
            if ((File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0)
                throw new SetupError("I101", "不支持将链接目录作为安装或数据目录。请另选普通文件夹。");
            string probe = Path.Combine(path, ".write-test-" + Guid.NewGuid().ToString("N"));
            using (new FileStream(probe, FileMode.CreateNew, FileAccess.Write, FileShare.None, 1, FileOptions.DeleteOnClose)) { }
        }

        internal static string Folder(string raw)
        {
            string text = (raw ?? "").Trim().Trim('"');
            if (!Regex.IsMatch(text, @"^[a-zA-Z]:[\\/]") || text.IndexOfAny(new [] {'"', '*', '?', '\n', '\r'}) >= 0)
                throw new SetupError("I101", "请选择本机磁盘上的文件夹。");
            string result = Path.GetFullPath(text).TrimEnd('\\');
            if (result.Length <= 3 || result.Length > 190 || result.EndsWith(".") ||
                result.IndexOf(':', 2) >= 0)
                throw new SetupError("I101", "请选择有效的子文件夹，路径最长 190 个字符。");
            var drive = new DriveInfo(Path.GetPathRoot(result));
            if (drive.DriveType != DriveType.Fixed && drive.DriveType != DriveType.Removable)
                throw new SetupError("I101", "路径应在本机磁盘上。");
            return result;
        }
        internal static bool Same(string a, string b)
        {
            return String.Equals(a.TrimEnd('\\'), b.TrimEnd('\\'), StringComparison.OrdinalIgnoreCase);
        }
        internal static bool RoomFile(string name)
        {
            return Regex.IsMatch(name, @"^[0-9]{6}\.gwroom$", RegexOptions.IgnoreCase);
        }
        static bool Known(string file)
        {
            var name = Path.GetFileName(file);
            return RoomFile(name) || name == "updates-disabled" || name == "updates-auto-install" || name == "preferences.json" ||
                   name == "config.json" || name == "settings.json" || name == "desk-tycoon.ini";
        }
        static IEnumerable<string> Files(string path)
        {
            foreach (var file in Directory.GetFiles(path))
                if (Known(file) && (File.GetAttributes(file) & FileAttributes.ReparsePoint) == 0)
                    yield return file;
        }
        internal static string FindLegacy(string path)
        {
            if (String.IsNullOrWhiteSpace(path) || !Directory.Exists(path)) return null;
            foreach (var name in new [] { "desk-tycoon-data", "gongwei-data", "" })
            {
                string dir = Path.Combine(path, name);
                if (!Directory.Exists(dir) || (File.GetAttributes(dir) & FileAttributes.ReparsePoint) != 0) continue;
                // Auto-detection must not import an unrelated config.json beside the installer.
                if (name.Length == 0 && !Same(Path.GetFileName(dir), "desk-tycoon-data") &&
                    !Same(Path.GetFileName(dir), "gongwei-data") &&
                    !Files(dir).Any(f => RoomFile(Path.GetFileName(f)) || Path.GetFileName(f) == "updates-disabled")) continue;
                if (Files(dir).Any()) return Folder(dir);
            }
            return null;
        }
        // The portable game stores files beside the EXE. Avoid a drive scan:
        // look only in app-specific subfolders and at the active EXE location.
        static IEnumerable<string> Candidates(string program)
        {
            string parent = Path.GetDirectoryName(program);
#if TEST
            // Never read the user's real folders in the test package.
            yield return Path.Combine(parent, "portable");
#else
            yield return AppDomain.CurrentDomain.BaseDirectory;
            foreach (var proc in System.Diagnostics.Process.GetProcessesByName("desk-tycoon"))
            {
                string path = null;
                using (proc)
                {
                    try { if (!proc.HasExited) path = proc.MainModule.FileName; }
                    catch (System.ComponentModel.Win32Exception) { }
                    catch (InvalidOperationException) { }
                }
                if (path != null) yield return Path.GetDirectoryName(path);
            }
            string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string downloads = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Downloads");
            foreach (var root in new[] { Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),
                downloads, Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), local,
                Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), Path.Combine(local, "Programs") })
            {
                if (String.IsNullOrEmpty(root)) continue;
                yield return root;
                foreach (var game in new[] { "DeskTycoon", "desk-tycoon", "desk-tycoon-windows-x64", GameFolder })
                    yield return Path.Combine(root, game);
            }
#endif
            yield return parent;
            yield return program;
        }

        internal static string[] Discover(string program, string data)
        {
            if (File.Exists(Path.Combine(data, Managed))) return new string[0];
            var matches = new List<string>();
            foreach (var root in Candidates(program).Distinct(StringComparer.OrdinalIgnoreCase))
            {
                if (String.IsNullOrEmpty(root) || !Path.IsPathRooted(root)) continue;
                foreach (string sub in new[] { "desk-tycoon-data", "gongwei-data" })
                {
                    try
                    {
                        string path = Path.Combine(root, sub);
                        if (Same(path, data) || !Directory.Exists(path)) continue;
                        string found = FindLegacy(path);
                        if (found != null && !Same(found, data)) matches.Add(found);
                    }
                    catch (IOException) { }
                    catch (UnauthorizedAccessException) { }
                    catch (InvalidOperationException) { }
                    catch (ArgumentException) { }
                }
            }
            return matches.Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
        }

        static void Archive(ZipArchive zip, string file, string group)
        {
            var entry = zip.CreateEntry(group + "/" + Path.GetFileName(file), CompressionLevel.Optimal);
            using (var input = File.OpenRead(file))
            using (var output = entry.Open()) input.CopyTo(output);
        }
        static void CopyMissing(string source, string target)
        {
            // .gwroom files must never become visible to the server half written.
            var temp = Path.Combine(Path.GetDirectoryName(target), ".saving-import-" + Guid.NewGuid().ToString("N"));
            try
            {
                using (var input = File.OpenRead(source))
                using (var output = new FileStream(temp, FileMode.CreateNew, FileAccess.Write, FileShare.None))
                {
                    input.CopyTo(output);
                    output.Flush(true);
                }
                File.Move(temp, target);
            }
            finally { if (File.Exists(temp)) File.Delete(temp); }
        }
        internal void Prepare()
        {
            DirectoryName = Folder(DirectoryName);
            CheckWritable(DirectoryName);
            if (!String.IsNullOrWhiteSpace(Legacy))
            {
                Legacy = FindLegacy(Folder(Legacy));
                if (Legacy == null) throw new SetupError("I103", "检测到的旧版数据已移走。请重新打开安装包再扫描，或在安装确认时跳过复制。");
                if (Same(DirectoryName, Legacy)) Legacy = null;
            }
            string[] current = Files(DirectoryName).ToArray();
            string[] prior = String.IsNullOrWhiteSpace(Legacy) ? new string[0] : Files(Legacy).ToArray();
            var unique = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (var f in current.Concat(prior))
                if (RoomFile(Path.GetFileName(f))) unique.Add(Path.GetFileName(f));
            if (unique.Count > 128) throw new SetupError("I103", "合并后超过 128 个房间。请先备份并整理旧存档，或在确认安装时跳过复制。");
            Rooms = unique.Count;
            if (current.Length + prior.Length > 0)
            {
                string folder = Path.Combine(DirectoryName, "Backups");
                Directory.CreateDirectory(folder);
                if ((File.GetAttributes(folder) & FileAttributes.ReparsePoint) != 0)
                    throw new SetupError("I103", "备份文件夹不能使用链接，请选择普通目录。");
                Backup = Path.Combine(folder, "setup-" + DateTime.Now.ToString("yyyyMMdd-HHmmss") +
                    "-" + Guid.NewGuid().ToString("N").Substring(0, 8) + ".zip");
                using (var file = new FileStream(Backup, FileMode.CreateNew, FileAccess.Write, FileShare.None))
                using (var zip = new ZipArchive(file, ZipArchiveMode.Create))
                {
                    foreach (var f in current) Archive(zip, f, "current");
                    foreach (var f in prior) Archive(zip, f, "import");
                }
                foreach (var f in prior)
                {
                    // Keep opt-in local to the installation which granted it.
                    if (Same(Path.GetFileName(f), "updates-auto-install")) continue;
                    string target = Path.Combine(DirectoryName, Path.GetFileName(f));
                    if (File.Exists(target)) { Conflicts++; continue; }
                    CopyMissing(f, target);
                    Imported++;
                }
            }
        }

        // Only suppress future detection once Windows has accepted the package.
        internal void Complete()
        {
            string marker = Path.Combine(DirectoryName, Managed);
            if (!File.Exists(marker))
            {
                using (var f = new FileStream(marker, FileMode.CreateNew, FileAccess.Write)) f.WriteByte(1);
            }
        }
    }
}
