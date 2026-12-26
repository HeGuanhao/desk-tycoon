using System;
using System.Drawing;
using System.IO;
using System.Diagnostics;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace DeskTycoonSetup
{
    internal sealed class Wizard : Form
    {
        static readonly Color Ink = Color.FromArgb(31, 54, 53);
        static readonly Color Green = Color.FromArgb(13, 122, 91);
        static readonly Color Gray = Color.FromArgb(85, 106, 108);
        static readonly Color Pale = Color.FromArgb(238, 248, 244);
        readonly Package package;
        readonly TextBox target;
        readonly Label location, detection;
        readonly ComboBox sources;
        string program, data;
        readonly Button cancel, install, remove;
        readonly CheckBox desktop, menu, startup;
        readonly Label message;
        readonly Panel settings, footer;
        bool busy;

        Label TextBlock(Control parent, string value, int x, int y, int w, int h, float size, Color color, bool bold)
        {
            var label = new Label { Text = value, BackColor = Color.Transparent, ForeColor = color,
                Font = new Font(Font.FontFamily, size, bold ? FontStyle.Bold : FontStyle.Regular),
                AutoSize = false, TextAlign = ContentAlignment.MiddleLeft, UseMnemonic = false };
            label.SetBounds(x, y, w, h);
            parent.Controls.Add(label);
            return label;
        }
        Button Command(Control parent, string name, int x, int y, int w, int h, bool primary)
        {
            var button = new Button { Text = name, FlatStyle = FlatStyle.Flat, Cursor = Cursors.Hand,
                BackColor = primary ? Green : Color.White, ForeColor = primary ? Color.White : Ink,
                UseVisualStyleBackColor = false, Font = new Font(Font.FontFamily, 10, primary ? FontStyle.Bold : FontStyle.Regular) };
            button.FlatAppearance.BorderColor = primary ? Green : Color.FromArgb(200, 215, 212);
            button.FlatAppearance.MouseOverBackColor = primary ? Color.FromArgb(10, 100, 77) : Pale;
            button.SetBounds(x, y, w, h);
            parent.Controls.Add(button);
            return button;
        }
        CheckBox Toggle(string title, bool selected, int x, int y, int w)
        {
            var check = new CheckBox { Checked = selected, Text = title, ForeColor = Ink, UseVisualStyleBackColor = true, Cursor = Cursors.Hand };
            check.SetBounds(x, y, w, 31);
            settings.Controls.Add(check);
            return check;
        }
        TextBox FolderField(string path, bool fixedPath)
        {
            TextBlock(settings, "安装位置", 28, 13, 120, 23, 10, Ink, true);
            TextBlock(settings, fixedPath ? "修复时沿用上次选择" : "将在所选位置创建「工位大亨」文件夹", 151, 13, 432, 23, 9, Gray, false);
            var box = new TextBox { Text = path, AccessibleName = "安装位置", ReadOnly = fixedPath, BorderStyle = BorderStyle.FixedSingle,
                Font = new Font(Font.FontFamily, 10), ForeColor = Ink, BackColor = fixedPath ? Color.FromArgb(244,247,247) : Color.White };
            box.SetBounds(29, 42, 476, 30);
            settings.Controls.Add(box);
            var browse = Command(settings, "浏览…", 513, 39, 76, 31, false);
            browse.AccessibleName = "浏览安装位置";
            browse.Enabled = !fixedPath;
            browse.Click += (s, e) => {
                using (var picker = new FolderBrowserDialog { Description = "选择安装位置，将自动创建「工位大亨」文件夹。",
                    ShowNewFolderButton = true, SelectedPath = box.Text })
                {
                    if (picker.ShowDialog(this) != DialogResult.OK) return;
                    box.Text = picker.SelectedPath;
                    box.Select(box.Text.Length, 0);
                    box.ScrollToCaret();
                }
            };
            return box;
        }

        void Detect()
        {
            sources.Items.Clear();
            sources.Visible = false;
            try
            {
                program = package.Installed ? package.Target : Profile.InstallPath(target.Text);
                data = Profile.DataPath(program);
                location.Text = "实际目录   " + program;
                string[] found = Profile.Discover(program, data);
                bool existing = File.Exists(Path.Combine(data, Profile.Managed));
                detection.Text = existing ? "已识别本机数据，继续使用原存档和设置。" :
                    found.Length == 0 ? "暂未发现旧版数据。旧 EXE 放在其他位置时，可把安装包放到它旁边再打开。" :
                    found.Length == 1 ? "发现旧版存档或设置，安装前将请你确认是否复制。" :
                    "发现多份旧数据，请从已识别的记录中选择一份。";
                if (found.Length != 0)
                {
                    sources.Items.AddRange(found);
                    sources.SelectedIndex = 0;
                    sources.Visible = true;
                    sources.Enabled = found.Length > 1;
                }
                install.Enabled = true;
            }
            catch (Exception ex)
            {
                location.Text = "请选择可写的本地文件夹";
                detection.Text = SetupError.Explain(ex);
                install.Enabled = false;
            }
        }

        internal Wizard(Package manager, Options o)
        {
            package = manager;
            SuspendLayout();
            Text = "工位大亨 · 安装向导";
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            Font = new Font("Microsoft YaHei UI", 10F);
            FormBorderStyle = FormBorderStyle.FixedSingle;
            StartPosition = FormStartPosition.CenterScreen;
            MaximizeBox = false;
            AutoScaleDimensions = new SizeF(96F, 96F);
            AutoScaleMode = AutoScaleMode.Dpi;
            BackColor = Color.White;
            ClientSize = new Size(618, 537);
            var header = new Panel { BackColor = Pale, Bounds = new Rectangle(0,0,618,91) };
            Controls.Add(header);
            var logo = new PictureBox { SizeMode = PictureBoxSizeMode.Zoom, Bounds = new Rectangle(27,16,58,58),
                Image = new Icon(Icon, 64, 64).ToBitmap() };
            header.Controls.Add(logo);
            TextBlock(header, "工位大亨", 98, 11, 191, 41, 18, Green, true);
            TextBlock(header, manager.Installed ? "更新或修复安装  ·  继续使用已有存档" : "安装向导  ·  仅为当前 Windows 用户安装", 100, 48, 361, 28, 10, Gray, false);
            var ver = TextBlock(header, "v" + Build.Number + "   /   x64", 440, 28, 148, 34, 10, Green, true);
            ver.TextAlign = ContentAlignment.MiddleRight;
            settings = new Panel { Bounds = new Rectangle(0, 91, 618, 367) };
            Controls.Add(settings);
            target = FolderField(Path.GetDirectoryName(o.Target), manager.Installed);
            location = TextBlock(settings, "", 29, 75, 558, 25, 9, Green, false);
            location.AutoEllipsis = true;
            TextBlock(settings, "旧版数据", 28, 110, 139, 24, 10, Ink, true);
            TextBlock(settings, "自动检测", 118, 110, 142, 24, 9, Gray, false);
            detection = TextBlock(settings, "", 29, 136, 558, 41, 9.25F, Gray, false);
            sources = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, AccessibleName = "自动识别的旧版数据",
                ForeColor = Ink, Font = new Font(Font.FontFamily, 9F), DropDownWidth = 720 };
            sources.SetBounds(29, 181, 558, 29);
            settings.Controls.Add(sources);
            desktop = Toggle("创建桌面快捷方式", o.Desktop, 30, 228, 176);
            menu = Toggle("创建开始菜单快捷方式", o.Menu, 215, 228, 218);
            startup = Toggle("开机自动启动", o.Startup, 458, 228, 135);
            var notice = new Panel { BackColor = Color.FromArgb(245,248,248), Bounds = new Rectangle(29, 270, 560, 80) };
            settings.Controls.Add(notice);
            message = TextBlock(notice, "", 10, 3, 540, 74, 9.25F, Gray, false);
            message.Text = "程序、存档、设置和日志都在同一目录。卸载时保留存档和设置。旧数据仅在确认后复制，同名文件先备份再保留当前版本。安装前请从托盘「保存并退出」。";
            footer = new Panel { BackColor = Color.FromArgb(248,250,250), Bounds = new Rectangle(0,458,618,79) };
            Controls.Add(footer);
            remove = Command(footer, "卸载游戏", 29, 19, 104, 40, false);
            remove.ForeColor = Color.FromArgb(159,61,35);
            remove.Visible = manager.Installed;
            remove.Click += async (s,e) => {
                if (MessageBox.Show(this, "将移除程序、快捷方式和开机启动项。\n存档和配置继续保留在\n" + data + "\n\n确定要卸载吗？",
                    "卸载工位大亨", MessageBoxButtons.OKCancel, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2) == DialogResult.OK)
                    await Apply(true);
            };
            cancel = Command(footer, "取消", 330, 19, 101, 40, false);
            cancel.Click += (s,e) => Close();
            install = Command(footer, manager.Installed ? "更新或修复" : "立即安装", 443, 19, 146, 40, true);
            target.TextChanged += (s,e) => Detect();
            Detect();
            install.Click += async (s,e) => await Apply(false);
            ActiveControl = install;
            AcceptButton = install;
            CancelButton = cancel;
            FormClosing += (s,e) => { if (busy) e.Cancel = true; };
            ResumeLayout(true);
        }

        void Notify(string text)
        {
            MessageBox.Show(this, text, "工位大亨", MessageBoxButtons.OK, MessageBoxIcon.Information);
        }

        async Task Apply(bool uninstall)
        {
            if (busy) return;
            var options = new Options { Target = program, Data = data, Source = sources.SelectedItem as string,
                Desktop = desktop.Checked, Menu = menu.Checked, Startup = startup.Checked };
            if (!uninstall)
            {
                string summary = "将工位大亨安装到\n" + options.Target + "\n\n存档、设置、备份和日志位于\n" + options.Data;
                if (options.Source == null)
                {
                    if (MessageBox.Show(this, summary + "\n\n已有存档将保留。确认安装吗？", "确认安装",
                        MessageBoxButtons.OKCancel, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2) != DialogResult.OK) return;
                }
                else
                {
                    var answer = MessageBox.Show(this, summary + "\n\n是否同时复制以下旧版存档和设置？\n" + options.Source +
                        "\n\n是　安装并复制，保留原件和当前同名文件\n否　仅安装\n取消　返回检查安装位置",
                        "确认安装与数据迁移", MessageBoxButtons.YesNoCancel, MessageBoxIcon.Question, MessageBoxDefaultButton.Button3);
                    if (answer == DialogResult.Cancel) return;
                    if (answer == DialogResult.No) options.Source = null;
                }
            }
            busy = true;
            string caption = install.Text;
            settings.Enabled = footer.Enabled = false;
            install.Text = uninstall ? "正在卸载…" : "正在安装…";
            UseWaitCursor = true;
            try
            {
                Profile saved = null;
                await Task.Run(() => {
                    if (uninstall) package.Uninstall();
                    else saved = package.Install(options);
                });
                UseWaitCursor = false;
                busy = false;
                if (uninstall) Notify("工位大亨已卸载。存档和配置保留在\n" + options.Data);
                else
                {
                    string info = "安装完成。数据目录中有 " + saved.Rooms + " 份存档。\n" + options.Data;
                    if (saved.Imported > 0) info += "\n已导入 " + saved.Imported + " 个旧版文件。";
                    if (saved.Conflicts > 0) info += "\n保留了 " + saved.Conflicts + " 个同名文件的当前版本。";
                    if (saved.Backup != null) info += "\n备份保存在 " + saved.Backup;
                    if (MessageBox.Show(this, info + "\n\n现在开始游戏吗？", "工位大亨", MessageBoxButtons.YesNo, MessageBoxIcon.Information) == DialogResult.Yes)
                    {
                        try { Process.Start(new ProcessStartInfo(Path.Combine(options.Target, Package.Game)) { WorkingDirectory = options.Target, UseShellExecute = false }); }
                        catch (Exception e) { Notify("[DT-I109] 游戏已经安装，启动失败。请从安装目录打开 desk-tycoon.exe。\n" + e.Message); }
                    }
                }
                Close();
            }
            catch (Exception ex)
            {
                busy = false;
                settings.Enabled = footer.Enabled = true;
                install.Text = caption;
                UseWaitCursor = false;
                Notify(SetupError.Explain(ex));
            }
        }
    }

    internal static class Setup
    {
        [STAThread]
        static int Main(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            using (var mutex = new Mutex(false, "Local\\DeskTycoon.Setup." + Build.ProfileId))
            {
                try
                {
                    if (!mutex.WaitOne(0)) throw new SetupError("I107", "安装向导已在运行。");
                    var package = new Package();
                    var options = package.Read();
#if TEST
                    return SetupTests.Run(args, package, options);
#else
                    Application.Run(new Wizard(package, options));
                    return 0;
#endif
                }
                catch (Exception ex)
                {
#if TEST
                    Console.Error.WriteLine(ex);
#else
                    MessageBox.Show(SetupError.Explain(ex), "工位大亨安装向导", MessageBoxButtons.OK, MessageBoxIcon.Error);
#endif
                    return 1;
                }
            }
        }
    }
}
