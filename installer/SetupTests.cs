// Compiled only into an isolated test product. It uses a different MSI
// family, test shortcut folders and an inert registry key instead of Run.
using System;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Linq;
using Microsoft.Win32;

namespace DeskTycoonSetup
{
    internal static class SetupTests
    {
        static void Require(bool ok, string reason)
        {
            if (!ok) throw new Exception(reason);
        }

        static void TestMigration(string root)
        {
            string old = Path.Combine(root, "旧版", "gongwei-data");
            string dest = Path.Combine(root, "迁移测试");
            Directory.CreateDirectory(old);
            Directory.CreateDirectory(dest);
            File.WriteAllText(Path.Combine(old, "100001.gwroom"), "old");
            File.WriteAllText(Path.Combine(old, "100002.gwroom"), "room");
            File.WriteAllText(Path.Combine(old, "preferences.json"), "{}");
            File.WriteAllText(Path.Combine(old, "updates-disabled"), "1");
            File.WriteAllText(Path.Combine(old, "updates-auto-install"), "1");
            File.WriteAllText(Path.Combine(old, ".saving-unfinished"), "ignore");
            File.WriteAllText(Path.Combine(old, "unrelated.txt"), "ignore");
            File.WriteAllText(Path.Combine(dest, "100001.gwroom"), "current");
            var p = new Profile { DirectoryName = dest, Legacy = Path.GetDirectoryName(old) };
            p.Prepare();
            Require(!File.Exists(Path.Combine(dest, Profile.Managed)), "migration marked complete before install");
            p.Complete();
            Require(!File.Exists(Path.Combine(dest, "updates-auto-install")), "copied automatic installation consent");
            Require(File.Exists(Path.Combine(dest, Profile.Managed)), "successful install not recorded");
            Require(p.Conflicts == 1 && p.Imported == 3 && p.Rooms == 2, "migration counts");
            Require(File.ReadAllText(Path.Combine(dest, "100001.gwroom")) == "current", "replaced current room");
            Require(File.ReadAllText(Path.Combine(old, "100001.gwroom")) == "old", "modified old room");
            Require(!File.Exists(Path.Combine(dest, "unrelated.txt")) && !File.Exists(Path.Combine(dest, ".saving-unfinished")), "import too broad");
            Require(File.Exists(Path.Combine(dest, "updates-disabled")) && File.Exists(Path.Combine(dest, "preferences.json")), "settings missing");
            using (var zip = new ZipArchive(File.OpenRead(p.Backup), ZipArchiveMode.Read))
            {
                Require(zip.GetEntry("import/updates-auto-install") != null, "incomplete backup");
                Require(zip.GetEntry("current/100001.gwroom") != null && zip.GetEntry("import/100001.gwroom") != null, "conflict not backed up");
            }
            Require(Profile.Discover(root, dest).Length == 0, "reimported completed games");
            string parent = Path.Combine(root, "管理目录");
            Require(Profile.InstallPath(parent).Equals(Path.Combine(parent, "工位大亨")), "wrong default target");
            Require(Profile.InstallPath(Profile.InstallPath(parent)).Equals(Profile.InstallPath(parent)), "nested program directory");
            Require(SetupError.Explain(new IOException()).Contains("DT-I104"), "missing file error code");
            Require(SetupError.Explain(new SetupError("I103", "导入失败")).Contains("DT-I103"), "missing import error code");
            foreach (string value in new [] { @"C:\", @"\\invalid\share", @"relative", @"C:\x"" y" })
            {
                try { Profile.Folder(value); throw new Exception("Invalid target accepted"); }
                catch (SetupError e) { Require(e.Message.Contains("DT-I101"), "missing path code"); }
            }
        }
        internal static int Run(string[] args, Package package, Options o)
        {
            Require(args.Length == 2, "Usage: setup-test.exe command testDirectory");
            string root = Profile.Folder(args[1]);
            Require(Path.GetFileName(root).Equals("qa-" + Build.ProfileId, StringComparison.OrdinalIgnoreCase), "not the package test directory");
            string app = Profile.InstallPath(Path.Combine(root, "游戏 App"));
            Require(Profile.Same(app, Profile.InstallPath(app)) && Path.GetFileName(app) == "工位大亨", "incorrect program directory");
            string data = Profile.DataPath(app);
            Directory.CreateDirectory(root);
            if (package.Installed)
            {
                Require(Profile.Same(app, o.Target) && Profile.Same(data, o.Data), "unexpected registered install path");
            }
            else
            {
                Require(o.Desktop && !o.Menu && !o.Startup, "unsafe defaults");
                o.Target = app;
                o.Data = data;
            }
            string mode = args[0];
            if (mode == "inspect")
            {
                TestMigration(Path.Combine(root, "check-" + Guid.NewGuid().ToString("N")));
                // The preview is never installed. Use a short example on this
                // drive so the screenshot shows the full generated folder.
                o.Target = Profile.InstallPath(Path.Combine(Path.GetPathRoot(root), "游戏"));
                o.Data = Profile.DataPath(o.Target);
                using (var form = new Wizard(package, o))
                {
                    form.ShowInTaskbar = false;
                    form.StartPosition = System.Windows.Forms.FormStartPosition.Manual;
                    form.Location = new Point(-29000, -29000);
                    form.Opacity = 0;
                    form.Show();
                    System.Windows.Forms.Application.DoEvents();
                    var choices = form.Controls.OfType<System.Windows.Forms.Panel>()
                        .SelectMany(panel => panel.Controls.OfType<System.Windows.Forms.CheckBox>()).ToArray();
                    Require(choices.Length == 3 && choices.All(c => c.Checked == (c.Text == "创建桌面快捷方式"))
                        && choices.Count(c => c.Checked) == 1, "wizard shortcut defaults");
                    Require(form.Controls.OfType<System.Windows.Forms.Panel>()
                        .SelectMany(panel => panel.Controls.OfType<System.Windows.Forms.Label>())
                        .Any(label => label.Text.EndsWith(o.Target)), "wizard missing full installation directory");
                    using (var frame = new Bitmap(form.Width, form.Height))
                    {
                        form.DrawToBitmap(frame, new Rectangle(Point.Empty, form.Size));
                        frame.Save(Path.Combine(root,"wizard.png"));
                    }
                }
            }
            else if (mode == "remove")
            {
                if (package.Installed) package.Uninstall();
                Require(!File.Exists(Path.Combine(app, Package.Game)), "left the game behind");
                using (var r = Registry.CurrentUser.OpenSubKey(Package.Registration))
                    Require(r == null || r.GetValue("ProductCode") == null, "stale registration");
            }
            else
            {
                Require(mode=="install" || mode=="repair" || mode=="restore", "unknown test stage");
                if (mode == "install")
                {
                    Require(!package.Installed, "already installed");
                    var found = Profile.Discover(app, data);
                    Require(found.Length == 1 && Profile.Same(found[0], Path.Combine(root, "游戏 App", "portable", "desk-tycoon-data")), "legacy detection");
                    o.Source = found[0];
                }
                if (mode == "repair")
                {
                    Require(package.Installed, "no test install");
                    o.Desktop = false;
                    o.Menu = o.Startup = true;
                }
                var info = package.Install(o);
                Console.WriteLine("Rooms {0}   Imported {1}   Conflicts {2}", info.Rooms, info.Imported, info.Conflicts);
                var installed = new Package();
                var now = installed.Read();
                Require(installed.Installed && Profile.Same(app, now.Target) && Profile.Same(data, now.Data), "registration");
                Require(now.Startup == o.Startup && now.Desktop == o.Desktop && now.Menu == o.Menu, "options");
                Require(File.Exists(Path.Combine(app,Package.Game)) && File.Exists(Path.Combine(app, "desk-tycoon.install")), "missing payload");
                foreach (var folder in new [] {"TestDesktop", "TestMenu"})
                {
                    string dir = Path.Combine(app, folder);
                    bool shortcut = Directory.Exists(dir) && Directory.GetFiles(dir, "*.lnk").Length==1;
                    Require(shortcut == (folder == "TestDesktop" ? o.Desktop : o.Menu), "shortcut mismatch: " + dir);
                }
                using (var run = Registry.CurrentUser.OpenSubKey(Package.Registration + @"\TestRun"))
                {
                    string command = run == null ? null : run.GetValue("DeskTycoon") as string;
                    Require(o.Startup ? command == "\"" + Path.Combine(app,Package.Game) + "\" -open=false" : command == null, "startup option");
                }
                Console.WriteLine("Product {0} at {1}", installed.Previous, installed.Target);
            }
            Console.WriteLine("PASS {0}", mode);
            return 0;
        }
    }
}
