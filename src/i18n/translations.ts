export type PavilionLang = "en" | "id" | "ja" | "ko";

export const PAVILION_LANGUAGES: ReadonlyArray<{ id: PavilionLang; label: string }> = [
  { id: "en", label: "English" },
  { id: "id", label: "Indonesia" },
  { id: "ja", label: "日本語" },
  { id: "ko", label: "한국어" },
];

export const LANG_LOCALE: Record<PavilionLang, string> = {
  en: "en-US",
  id: "id-ID",
  ja: "ja-JP",
  ko: "ko-KR",
};

export interface Translations {
  // TopBar tooltips & general
  quitPavilionTitle: string;
  systemMonitorTitle: string;
  micMutedAria: string;
  micActiveAria: string;
  unmuteMic: string;
  muteMic: string;
  focusTitle: string;
  spotlightTitle: string;
  trayTitle: string;
  controlCenterTitle: string;
  settingsTitle: string;
  notificationsTitle: string;
  calendarTitle: string;

  // TopBar menus
  menuFile: string;
  menuEdit: string;
  menuView: string;
  menuApps: string;
  newExplorer: string;
  openTerminal: string;
  openNotes: string;
  quitApp: string;
  clipboardHistory: string;
  taskManager: string;
  snapLeft: string;
  snapRight: string;
  snapCenter: string;
  snapMaximize: string;
  autoHideDock: string;
  showDesktop: string;

  // Media / Monitor / Volume / WiFi / Calendar
  nowPlaying: string;
  previousTrack: string;
  playPause: string;
  nextTrack: string;
  systemMonitor: string;
  cpuUsage: string;
  ramUsage: string;
  topMemoryApps: string;
  sound: string;
  muted: string;
  mute: string;
  unmute: string;
  display: string;
  wifi: string;
  connected: string;
  disconnected: string;
  bluetooth: string;
  openSettings: string;
  autoHide: string;
  startup: string;
  enabled: string;
  on: string;
  off: string;
  lockScreen: string;
  weekdays: readonly [string, string, string, string, string, string, string];

  // Spotlight
  spotlightPlaceholder: string;
  spotlightCalcLabel: string;
  spotlightNoMatch: string;

  // System Tray
  systemTray: string;
  loading: string;
  appsCount: (n: number) => string;
  trayScanning: string;
  trayEmpty: string;
  trayOpen: string;
  trayQuit: string;
  winTray: string;

  // Focus (Pomodoro, Timer, Stopwatch & Ambient)
  focus: string;
  pomodoro: string;
  timer: string;
  stopwatch: string;
  phaseFocus: string;
  phaseShort: string;
  phaseLong: string;
  sessionFocus: string;
  sessionShort: string;
  sessionLong: string;
  completedCount: (n: number) => string;
  start: string;
  pause: string;
  reset: string;
  lap: string;
  ambientTitle: string;
  autoFocus: string;
  soundOff: string;
  soundRain: string;
  soundWaves: string;
  soundFire: string;
  soundCafe: string;
  soundWhite: string;
  volShort: string;

  // Dock
  dockRestore: string;
  dockMinimize: string;
  dockClose: string;
  dockOpenNew: string;
  dockMinimizedTag: string;
  recycleBin: string;
  keepAwake: string;
  dockWindows: string;
  quickNoteNew: string;
  spotCmdTag: string;
  spotCmdKeepAwake: string;
  spotCmdCleanRam: string;
  spotCmdMoodboard: string;
  spotCmdKana: string;
  spotCmdSettings: string;
  spotCmdTrash: string;
  dockFollowCursor: string;
  dockFollowCursorDesc: string;
  dockPin: string;
  dockUnpin: string;
  dockMinimized: string;
  backupSection: string;
  backupFolder: string;
  backupFolderPlaceholder: string;
  backupAutoDaily: string;
  backupAutoDailyDesc: string;
  backupNow: string;
  backupRunning: string;
  backupFolderSaved: string;
  backupNever: string;
  backupLastAt: string;
  startMenuTitle: string;
  winKeyHookLabel: string;
  winKeyHookHint: string;
  startMenuSearch: string;
  startMenuPinned: string;
  startMenuRecent: string;
  startMenuAllApps: string;
  startMenuShowAll: string;
  startMenuShowLess: string;
  startMenuPin: string;
  startMenuUnpin: string;
  startMenuHome: string;
  startMenuDocuments: string;
  startMenuPictures: string;
  startMenuDownloads: string;
  startMenuOpenFolder: string;
  startMenuNoRecent: string;
  startMenuNoMatches: string;
  startMenuRecentlyAdded: string;
  startMenuPowerLock: string;
  startMenuPowerSleep: string;
  startMenuPowerRestart: string;
  startMenuPowerShutdown: string;
  startMenuPowerQuit: string;

  // Settings Window
  settingsHeading: string;
  tabGeneral: string;
  tabAppearance: string;
  tabSystem: string;
  tabDock: string;
  dockSubtitle: string;
  dockLivePreviewTitle: string;
  dockTriggerTitle: string;
  dockTriggerHover: string;
  dockTriggerHoverDesc: string;
  dockTriggerDodge: string;
  dockTriggerDodgeDesc: string;
  dockTriggerAlways: string;
  dockTriggerAlwaysDesc: string;
  dockHideDelayLabel: string;
  dockHideDelayDesc: string;
  dockIconSizingTitle: string;
  dockIconPxLabel: string;
  dockMaxZoomPxLabel: string;
  dockDefaultAppsTitle: string;
  dockDefaultBrowser: string;
  dockDefaultBrowserDesc: string;
  dockDefaultFiles: string;
  dockDefaultFilesDesc: string;
  dockDefaultTerminal: string;
  dockDefaultTerminalDesc: string;
  dockDefaultMusic: string;
  dockDefaultMusicDesc: string;
  dockDefaultEditor: string;
  dockDefaultEditorDesc: string;
  dockDefaultAuto: string;
  dockDefaultManual: string;
  displayRefreshLabel: string;
  animationFpsLabel: string;
  animationFpsDesc: string;
  animationFpsAuto: string;
  displayIdentifyBtn: string;
  displayClickHint: string;
  displayOrientationLabel: string;
  displayOrientLandscape: string;
  displayOrientPortrait: string;
  displayOrientLandscapeFlip: string;
  displayOrientPortraitFlip: string;
  displayBrightnessLabel: string;
  displayNightLightBtn: string;
  displayHdrBtn: string;
  tabDisplay: string;
  displaySubtitle: string;
  displayRefreshBtn: string;
  displayPrimaryBadge: string;
  displaySecondaryBadge: string;
  displayResolutionLabel: string;
  displayLogicalLabel: string;
  displayScaleLabel: string;
  displayPositionLabel: string;
  displayNoneFound: string;
  displayOpenWinSettings: string;
  resetDefault: string;
  quitPavilionBtn: string;
  languageLabel: string;
  languageDesc: string;
  autoHideDockDesc: string;
  dockMagLabel: string;
  dockMagDesc: string;
  dockSizeLabel: string;
  dockSizeDesc: string;
  genieLabel: string;
  genieDesc: string;
  autostartLabel: string;
  autostartDesc: string;
  themeLabel: string;
  themeDesc: string;
  themeDark: string;
  themeGlass: string;
  themeLight: string;
  accentLabel: string;
  accentDesc: string;
  opacityLabel: string;
  dockStyleLabel: string;
  dockStyleDesc: string;
  styleRound: string;
  stylePill: string;
  styleSharp: string;
  clock24hLabel: string;
  clock24hDesc: string;
  showDateLabel: string;
  showDateDesc: string;
  netSpeedLabel: string;
  netSpeedDesc: string;
  reduceMotionLabel: string;
  reduceMotionDesc: string;
  appMixer: string;
  noAudioApps: string;
  workspaceMode: string;
  modeDefault: string;
  modeWork: string;
  modeGaming: string;
  modeStudy: string;
  modeDefaultDesc: string;
  modeWorkDesc: string;
  modeGamingDesc: string;
  modeStudyDesc: string;
  minimizeWin: string;
  maximizeWin: string;
  restoreWin: string;
  closeWin: string;
  mergeTitlebarLabel: string;
  mergeTitlebarDesc: string;
  autohideTopbarTabbedLabel: string;
  autohideTopbarTabbedDesc: string;
  storageLabel: string;
  batteryRemaining: string;
  matchWindowsAccent: string;
  updatesLabel: string;
  updatesDesc: string;
  checkUpdatesBtn: string;
  tabShortcuts: string;
  searchSettingsPlaceholder: string;
  searchNoResults: string;
  spotlightHotkeyLabel: string;
  spotlightHotkeyDesc: string;
  hotkeyOff: string;
  shortcutsRefTitle: string;
  shortcutOpenSpotlight: string;
  shortcutQuickMath: string;
  shortcutClosePopover: string;
  shortcutWindowControls: string;
  topBarWidgetsTitle: string;
  showFocusPillLabel: string;
  showFocusPillDesc: string;
  showKanaPopLabel: string;
  showKanaPopDesc: string;
  showWorkspacePillLabel: string;
  showWorkspacePillDesc: string;
  showWindowControlsLabel: string;
  showWindowControlsDesc: string;
  showQuickNoteLabel: string;
  showQuickNoteDesc: string;
  quickNoteTitle: string;
  quickNotePlaceholder: string;
  quickNoteCopy: string;
  quickNoteCopied: string;
  quickNoteClear: string;
  spotlightClipTitle: string;
  spotlightClipOpen: string;
  spotlightClipRead: string;
  spotlightClipEmpty: string;
  spotlightClipBlocked: string;
  showActiveAppLabel: string;
  showActiveAppDesc: string;
  themePresetsLabel: string;
  themePresetsDesc: string;
  customColorLabel: string;
  trimRamLabel: string;
  trimRamDesc: string;
  trimRamBtn: string;
  trimRamDone: string;
  titlebarExclusionsLabel: string;
  titlebarExclusionsDesc: string;
  titlebarExclusionsPlaceholder: string;
  addBtn: string;
  noExclusionsYet: string;
  quickTools: string;
  quickKana: string;
  quickNoteShort: string;
  quickMic: string;
  quickMoodboard: string;
  audioOutputFallback: string;
  sectionDock: string;
  sectionMotionStartup: string;
  sectionThemeGlass: string;
  hideCustomTitlebarLabel: string;
  hideCustomTitlebarDesc: string;
  customTitlebarOffsetLabel: string;
  customTitlebarOffsetDesc: string;
  customTitlebarAppsLabel: string;
  customTitlebarAppsDesc: string;
  customTitlebarAppsPlaceholder: string;
  noCustomTitlebarApps: string;
  summaryAutoHide: string;
  summarySpotlight: string;
  blurLabel: string;
  topbarScaleLabel: string;
  topbarScaleDesc: string;
  scaleCompact: string;
  scaleNormal: string;
  scaleLarge: string;
  clockSecondsLabel: string;
  clockSecondsDesc: string;
  showWeekdayLabel: string;
  showWeekdayDesc: string;
  livePreviewLabel: string;
  resetTabBtn: string;
  diagnosticsLabel: string;
  diagnosticsDesc: (ver: string, res: string, dpr: string) => string;
  openKanaPopBtn: string;
  hideTaskbarLabel: string;
  hideTaskbarDesc: string;
  genieSpeedLabel: string;
  genieSpeedDesc: string;
  speedFast: string;
  speedNormal: string;
  speedSmooth: string;
  dockDelayLabel: string;
  dockDelayDesc: string;
  delayInstant: string;
  showNowPlayingLabel: string;
  showNowPlayingDesc: string;
  backupLabel: string;
  backupFormat: string;
  backupSaved: string;
  backupLoaded: string;
  backupInvalid: string;
  exportJson: string;
  importJson: string;
  restartLabel: string;
  restartDesc: string;
  restartBtn: string;
  appMenusAria: string;
  adjustVolume: string;
  batteryLabel: (pct: number, charging: boolean) => string;
  windowsSettings: string;
  openRecycleBin: string;
  launchAtStartup: string;
  fileExplorer: string;
  terminalApp: string;
  playing: string;
  paused: string;
  loadingProcesses: string;
  openTaskManager: string;
  cleanRamBtn: string;
  cleaningRam: string;
  ramFreed: string;
  wifiNotConnected: string;
  networkSettings: string;
  displayBrightnessAria: string;
  lockShort: string;
  trayTileHint: (label: string) => string;
  trayHoverHint: string;
  winTrayTooltip: string;
  prevMonth: string;
  nextMonth: string;
  backToToday: string;
  minutesShort: string;
}

export const TRANSLATIONS: Record<PavilionLang, Translations> = {
  en: {
    quitPavilionTitle: "Quit Pavilion Space",
    systemMonitorTitle: "System Monitor (CPU, RAM & Network)",
    micMutedAria: "Microphone muted",
    micActiveAria: "Microphone active",
    unmuteMic: "Unmute Microphone",
    muteMic: "Mute Microphone",
    focusTitle: "Focus — Pomodoro, Timer & Ambient Sound",
    spotlightTitle: "Spotlight Search",
    trayTitle: "System Tray",
    controlCenterTitle: "Control Center",
    settingsTitle: "Pavilion Settings",
    notificationsTitle: "Notification Center (Win+N)",
    calendarTitle: "Open Calendar",
    menuFile: "File",
    menuEdit: "Edit",
    menuView: "View",
    menuApps: "Apps",
    newExplorer: "New File Explorer",
    openTerminal: "Open Terminal",
    openNotes: "Open Notes",
    quitApp: "Quit Pavilion Space",
    clipboardHistory: "Clipboard History (Win+V)",
    taskManager: "Task Manager",
    snapLeft: "Snap Left",
    snapRight: "Snap Right",
    snapCenter: "Center Window",
    snapMaximize: "Maximize Window",
    autoHideDock: "Auto-Hide Dock",
    showDesktop: "Show Desktop",
    nowPlaying: "Now Playing",
    previousTrack: "Previous",
    playPause: "Play / Pause",
    nextTrack: "Next",
    systemMonitor: "System Monitor",
    cpuUsage: "CPU",
    ramUsage: "Memory",
    topMemoryApps: "Top Memory Apps",
    sound: "Sound",
    muted: "Muted",
    mute: "Mute",
    unmute: "Unmute",
    display: "Display",
    wifi: "Wi-Fi",
    connected: "Connected",
    disconnected: "Disconnected",
    bluetooth: "Bluetooth",
    openSettings: "Settings",
    autoHide: "Auto-Hide",
    startup: "Startup",
    enabled: "Enabled",
    on: "On",
    off: "Off",
    lockScreen: "Lock Screen",
    weekdays: ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"],
    spotlightPlaceholder: "Apps, math (25*4), units (10km to mi), #hex, clip...",
    spotlightCalcLabel: "Calculator",
    spotlightNoMatch: "No matching apps",
    systemTray: "System Tray",
    loading: "Loading...",
    appsCount: (n) => `${n} apps`,
    trayScanning: "Scanning background apps...",
    trayEmpty: "No active tray icons",
    trayOpen: "Open",
    trayQuit: "Quit",
    winTray: "Win Tray",
    focus: "Focus",
    pomodoro: "Pomodoro",
    timer: "Timer",
    stopwatch: "Stopwatch",
    phaseFocus: "Focus",
    phaseShort: "Break",
    phaseLong: "Long",
    sessionFocus: "Focus Session",
    sessionShort: "Short Break",
    sessionLong: "Long Break",
    completedCount: (n) => `${n} done`,
    start: "Start",
    pause: "Pause",
    reset: "Reset",
    lap: "Lap",
    ambientTitle: "Focus Sound",
    autoFocus: "Auto Focus",
    soundOff: "Off",
    soundRain: "Rain",
    soundWaves: "Waves",
    soundFire: "Fireplace",
    soundCafe: "Cafe",
    soundWhite: "White",
    volShort: "Vol",
    dockRestore: "Restore",
    dockMinimize: "Minimize",
    dockClose: "Close",
    dockOpenNew: "Open New",
    dockMinimizedTag: "Minimized",
    recycleBin: "Recycle Bin",
  keepAwake: "Keep Awake",
  dockWindows: "Open Windows",
  quickNoteNew: "New note",
  spotCmdTag: "Command",
  spotCmdKeepAwake: "Toggle Keep Awake",
  spotCmdCleanRam: "Clean System RAM",
  spotCmdMoodboard: "Open Moodboard",
  spotCmdKana: "Open Kana Pop",
  spotCmdSettings: "Open Settings",
  spotCmdTrash: "Open Recycle Bin",
    dockFollowCursor: "Follow Cursor Monitor",
    dockFollowCursorDesc: "Automatically move the Dock to whichever monitor your cursor is on",
    dockPin: "Pin to Dock",
    dockUnpin: "Unpin from Dock",
    dockMinimized: "Minimized",
    backupSection: "Profile Auto-Backup",
    backupFolder: "Backup Folder",
    backupFolderPlaceholder: "Default: Documents\\Pavilion Backups",
    backupAutoDaily: "Auto-Backup Daily",
    backupAutoDailyDesc: "Save Pavilion prefs, Dock pins, Quick Notes, Kana Pop SRS & Moodboards every 24h",
    backupNow: "Backup Now",
    backupRunning: "Backing up...",
    backupFolderSaved: "Backup saved",
    backupNever: "Never",
    backupLastAt: "Last backup",
    startMenuTitle: "Start Menu",
  winKeyHookLabel: "Windows Key opens Pavilion Start",
  winKeyHookHint: "Solo tap opens Pavilion; Win+D/E/R shortcuts still work normally",
    startMenuSearch: "Search for apps, settings, and documents",
    startMenuPinned: "Pinned",
    startMenuRecent: "Recent",
    startMenuAllApps: "All apps",
    startMenuShowAll: "Show all",
    startMenuShowLess: "Show less",
    startMenuPin: "Pin to Start",
    startMenuUnpin: "Unpin from Start",
    startMenuHome: "Home",
    startMenuDocuments: "Documents",
    startMenuPictures: "Pictures",
    startMenuDownloads: "Downloads",
    startMenuOpenFolder: "Open in Explorer",
    startMenuNoRecent: "No recent items yet",
    startMenuNoMatches: "No matching apps or documents",
    startMenuRecentlyAdded: "Recently added",
    startMenuPowerLock: "Lock",
    startMenuPowerSleep: "Sleep",
    startMenuPowerRestart: "Restart",
    startMenuPowerShutdown: "Shut down",
    startMenuPowerQuit: "Quit Pavilion",
    settingsHeading: "Pavilion Settings",
    tabGeneral: "General",
    tabAppearance: "Appearance",
    tabSystem: "System",
    tabDock: "Dock",
    dockSubtitle: "Dock trigger behavior, icon sizing, magnification, and default apps",
    dockLivePreviewTitle: "LIVE DOCK PREVIEW",
    dockTriggerTitle: "Dock Trigger Mode",
    dockTriggerHover: "Edge Hover",
    dockTriggerHoverDesc: "Move cursor to bottom edge",
    dockTriggerDodge: "Smart Dodge",
    dockTriggerDodgeDesc: "Hide only when windows overlap",
    dockTriggerAlways: "Always Visible",
    dockTriggerAlwaysDesc: "Stay on screen except fullscreen",
    dockHideDelayLabel: "Dock Hide Delay",
    dockHideDelayDesc: "Wait time before the Dock slides away after leaving",
    dockIconSizingTitle: "ICON SIZE & MAGNIFICATION",
    dockIconPxLabel: "Dock Icon Size",
    dockMaxZoomPxLabel: "Max Zoom Size",
    dockDefaultAppsTitle: "DEFAULT DOCK APPS",
    dockDefaultBrowser: "Default Browser",
    dockDefaultBrowserDesc: "Follow Windows default browser or choose a specific browser",
    dockDefaultFiles: "Default File Manager",
    dockDefaultFilesDesc: "Use File Explorer automatically or choose a custom manager",
    dockDefaultTerminal: "Default Terminal",
    dockDefaultTerminalDesc: "Used for quick terminal launches from the Dock",
    dockDefaultMusic: "Default Music Player",
    dockDefaultMusicDesc: "Leave automatic or pick your installed music app",
    dockDefaultEditor: "Notes / Code Editor",
    dockDefaultEditorDesc: "Choose your preferred note or code editor",
    dockDefaultAuto: "Automatic (System)",
    dockDefaultManual: "Not set (System)",
    displayRefreshLabel: "Refresh Rate",
    animationFpsLabel: "Animation FPS",
    animationFpsDesc: "Match your monitor refresh rate automatically or lock to a target FPS",
    animationFpsAuto: "Auto (Monitor Hz)",
    displayIdentifyBtn: "Identify",
    displayClickHint: "Click a monitor above to inspect or adjust its refresh rate and orientation",
    displayOrientationLabel: "Orientation",
    displayOrientLandscape: "Landscape",
    displayOrientPortrait: "Portrait",
    displayOrientLandscapeFlip: "Landscape (Flipped)",
    displayOrientPortraitFlip: "Portrait (Flipped)",
    displayBrightnessLabel: "Screen Brightness",
    displayNightLightBtn: "Night Light",
    displayHdrBtn: "HDR & Color",
    tabDisplay: "Display",
    displaySubtitle: "Detected monitors, resolution, DPI scaling, & layout",
    displayRefreshBtn: "Refresh",
    displayPrimaryBadge: "Primary",
    displaySecondaryBadge: "Secondary",
    displayResolutionLabel: "Resolution",
    displayLogicalLabel: "Logical",
    displayScaleLabel: "Scale",
    displayPositionLabel: "Position",
    displayNoneFound: "No monitors detected.",
    displayOpenWinSettings: "Windows Display Settings",
    resetDefault: "Reset Default",
    quitPavilionBtn: "Quit Pavilion",
    languageLabel: "Language",
    languageDesc: "Display language across Pavilion Space",
    autoHideDockDesc: "Automatically hide the Dock when not in use",
    dockMagLabel: "Dock Magnification",
    dockMagDesc: "Smooth wave zoom effect when hovering icons",
    dockSizeLabel: "Dock Icon Size",
    dockSizeDesc: "Choose compact, normal, or large icons",
    genieLabel: "Genie Animation",
    genieDesc: "60 FPS macOS-style minimize & restore effect",
    autostartLabel: "Launch at Login",
    autostartDesc: "Start Pavilion Space automatically with Windows",
    themeLabel: "Theme",
    themeDesc: "Color style for Top Bar, Dock, and panels",
    themeDark: "Dark",
    themeGlass: "Glass",
    themeLight: "Light",
    accentLabel: "Accent Color",
    accentDesc: "Color for active switches, sliders, and indicators",
    opacityLabel: "Transparency",
    dockStyleLabel: "Dock Corner Style",
    dockStyleDesc: "Corner roundness of the bottom Dock",
    styleRound: "Round",
    stylePill: "Pill",
    styleSharp: "Sharp",
    clock24hLabel: "24-Hour Clock",
    clock24hDesc: "Use 00:00–23:59 time format in Top Bar",
    showDateLabel: "Show Date",
    showDateDesc: "Display the date next to the Top Bar clock",
    netSpeedLabel: "Network Speed in Top Bar",
    netSpeedDesc: "Show real-time upload/download speed",
    reduceMotionLabel: "Reduce Motion (Power Saver)",
    reduceMotionDesc: "Disable blur and transitions to save GPU/battery",
  appMixer: "App Mixer",
  noAudioApps: "No active audio apps",
  workspaceMode: "Workspace Mode",
  modeDefault: "Normal",
  modeWork: "Work",
  modeGaming: "Gaming",
  modeStudy: "Study",
  modeDefaultDesc: "Standard effects & desktop shell",
  modeWorkDesc: "Focus timer ready ? Kana Pop paused",
  modeGamingDesc: "No blur/Genie ? RAM trimmed ? Kana Pop paused",
  modeStudyDesc: "Kana Pop active ? Rain ambient sound",
  minimizeWin: "Minimize",
  maximizeWin: "Maximize",
  restoreWin: "Restore",
  closeWin: "Close",
  mergeTitlebarLabel: "Merge Maximized Title Bar",
  mergeTitlebarDesc: "Hide classic window title bars when maximized so they blend into Top Bar",
  autohideTopbarTabbedLabel: "Auto-Hide Top Bar on Tabbed Apps",
  autohideTopbarTabbedDesc: "Auto-hide Top Bar when Chrome, Explorer, or VS Code is maximized (hover top edge to peek)",
  storageLabel: "Storage",
  batteryRemaining: "Battery Est.",
  matchWindowsAccent: "Match Windows",
  updatesLabel: "Software Updates",
  updatesDesc: "Open Pavilion Space on GitHub to check for new releases",
  checkUpdatesBtn: "Check GitHub",
    tabShortcuts: "Shortcuts",
    searchSettingsPlaceholder: "Search settings...",
    searchNoResults: "No matching settings",
    spotlightHotkeyLabel: "Spotlight Hotkey",
    spotlightHotkeyDesc: "Global keyboard shortcut to open Spotlight from any app",
    hotkeyOff: "Off",
    shortcutsRefTitle: "Quick Reference",
    shortcutOpenSpotlight: "Open / close Spotlight",
    shortcutQuickMath: "Quick calculator inside Spotlight (e.g. 24*18)",
    shortcutClosePopover: "Close active Top Bar popover",
    shortcutWindowControls: "Minimize, maximize, or close active app in Top Bar",
    topBarWidgetsTitle: "Top Bar Widgets",
    showFocusPillLabel: "Focus Timer Pill",
    showFocusPillDesc: "Show Pomodoro, timer, stopwatch & ambient sounds button",
    showKanaPopLabel: "Kana Pop (\u3042)",
    showKanaPopDesc: "Show Japanese learning minigame shortcut in Top Bar",
    showWorkspacePillLabel: "Workspace Mode Badge",
    showWorkspacePillDesc: "Show active Work / Gaming / Study pill in Top Bar",
    showWindowControlsLabel: "Active Window Controls (\u2014 \u25a1 \u00d7)",
    showWindowControlsDesc: "Smart mode: show minimize, maximize, and close in Top Bar only when the app title bar is merged (no duplicates)",
    showQuickNoteLabel: "Quick Note",
    showQuickNoteDesc: "Show a lightweight scratchpad popover in the Top Bar",
    quickNoteTitle: "Quick Note",
    quickNotePlaceholder: "Write a quick note... (auto-saved)",
    quickNoteCopy: "Copy",
    quickNoteCopied: "Copied",
    quickNoteClear: "Clear",
    spotlightClipTitle: "Clipboard",
    spotlightClipOpen: "Open History (Win+V)",
    spotlightClipRead: "Preview current text",
    spotlightClipEmpty: "Clipboard is empty or non-text",
    spotlightClipBlocked: "Clipboard read blocked by WebView permission",
    showActiveAppLabel: "Active App Name",
    showActiveAppDesc: "Show the currently focused application title on the left",
    themePresetsLabel: "Quick Theme Presets",
    themePresetsDesc: "Apply a coordinated theme, accent color, and opacity in one click",
    customColorLabel: "Custom",
    trimRamLabel: "Memory Optimization",
    trimRamDesc: "Immediately release unused Rust & WebView working-set memory",
    trimRamBtn: "Trim RAM Now",
    trimRamDone: "Trimmed!",
    titlebarExclusionsLabel: "Title Bar Merge Exclusions",
    titlebarExclusionsDesc: "Skip removing native title bars for these app processes (e.g. obs64.exe)",
    titlebarExclusionsPlaceholder: "App exe name (e.g. obs64.exe)",
    addBtn: "Add",
    noExclusionsYet: "No excluded apps yet",
    quickTools: "Quick Tools",
    quickKana: "Kana",
    quickNoteShort: "Note",
    quickMic: "Mic",
    quickMoodboard: "Moodboard",
    audioOutputFallback: "Audio Output",
    sectionDock: "Dock",
    sectionMotionStartup: "Motion & Startup",
    sectionThemeGlass: "Theme & Glass",
    hideCustomTitlebarLabel: "Hide Custom Title Bars",
    hideCustomTitlebarDesc: "Tuck custom PWA / Electron title bars (e.g. Gemini) behind the Top Bar when maximized",
    customTitlebarOffsetLabel: "Custom Title Bar Offset",
    customTitlebarOffsetDesc: "Height tucked behind the Top Bar (adjust if a thin strip remains)",
    customTitlebarAppsLabel: "Custom Title Bar Apps",
    customTitlebarAppsDesc: "App process or window title to merge into Top Bar (e.g. gemini, whatsapp, spotify)",
    customTitlebarAppsPlaceholder: "App name or window title (e.g. gemini)",
    noCustomTitlebarApps: "No custom title bar apps added",
    summaryAutoHide: "Auto-hide",
    summarySpotlight: "Spotlight",
    blurLabel: "Blur Intensity",
    topbarScaleLabel: "Top Bar Text Scale",
    topbarScaleDesc: "Adjust Top Bar font and icon density for your display",
    scaleCompact: "Compact",
    scaleNormal: "Normal",
    scaleLarge: "Large",
    clockSecondsLabel: "Show Seconds",
    clockSecondsDesc: "Display live seconds on the Top Bar clock",
    showWeekdayLabel: "Show Weekday",
    showWeekdayDesc: "Include the short day name next to the date",
    livePreviewLabel: "Live Preview",
    resetTabBtn: "Reset Tab",
    diagnosticsLabel: "Diagnostics",
    diagnosticsDesc: (ver, res, dpr) => `Pavilion v${ver} · ${res} @ ${dpr}x DPI`,
    openKanaPopBtn: "Open Kana Pop",
    hideTaskbarLabel: "Hide Windows Taskbar",
    hideTaskbarDesc: "Turn off anytime to restore the native taskbar",
    genieSpeedLabel: "Genie Speed",
    genieSpeedDesc: "Duration of minimize & restore animation",
    speedFast: "Fast",
    speedNormal: "Normal",
    speedSmooth: "Smooth",
    dockDelayLabel: "Dock Reveal Delay",
    dockDelayDesc: "Delay when cursor touches the bottom edge",
    delayInstant: "Instant",
    showNowPlayingLabel: "Now Playing in Top Bar",
    showNowPlayingDesc: "Show centered media controls in Top Bar",
    backupLabel: "Settings Backup",
    backupFormat: "JSON Format",
    backupSaved: "Saved",
    backupLoaded: "Loaded",
    backupInvalid: "Invalid file",
    exportJson: "Export JSON",
    importJson: "Import JSON",
    restartLabel: "Restart Pavilion Space",
    restartDesc: "Reload the shell (e.g. after changing DPI/resolution)",
    restartBtn: "Restart",
    appMenusAria: "Application menus",
    adjustVolume: "Adjust Volume",
    batteryLabel: (pct, charging) => (charging ? `Battery ${pct}% (Charging)` : `Battery ${pct}%`),
    windowsSettings: "Windows Settings",
    openRecycleBin: "Open Recycle Bin",
    launchAtStartup: "Launch at Startup",
    fileExplorer: "File Explorer",
    terminalApp: "Terminal",
    playing: "Playing",
    paused: "Paused",
    loadingProcesses: "Loading processes…",
    openTaskManager: "Open Task Manager...",
    cleanRamBtn: "Clean RAM",
    cleaningRam: "Cleaning RAM...",
    ramFreed: "Freed",
    wifiNotConnected: "Not connected to Wi-Fi",
    networkSettings: "Network Settings...",
    displayBrightnessAria: "Display Brightness",
    lockShort: "Lock",
    trayTileHint: (label) => `${label} (Left-click: Open • Right-click: Options)`,
    trayHoverHint: "Right-click an icon to Quit",
    winTrayTooltip: "Open native Windows System Tray (USB Eject, etc.)",
    prevMonth: "Previous month",
    nextMonth: "Next month",
    backToToday: "Back to today",
    minutesShort: "m",
  },
  id: {
    quitPavilionTitle: "Keluar dari Pavilion Space",
    systemMonitorTitle: "System Monitor (CPU, RAM & Jaringan)",
    micMutedAria: "Mikrofon dibisukan",
    micActiveAria: "Mikrofon aktif",
    unmuteMic: "Aktifkan Mikrofon",
    muteMic: "Bisukan Mikrofon",
    focusTitle: "Focus — Pomodoro, Timer & Suara Ambien",
    spotlightTitle: "Pencarian Spotlight",
    trayTitle: "System Tray",
    controlCenterTitle: "Control Center",
    settingsTitle: "Pengaturan Pavilion",
    notificationsTitle: "Pusat Notifikasi (Win+N)",
    calendarTitle: "Buka Kalender",
    menuFile: "File",
    menuEdit: "Edit",
    menuView: "Tampilan",
    menuApps: "Aplikasi",
    newExplorer: "Buka File Explorer",
    openTerminal: "Buka Terminal",
    openNotes: "Buka Catatan",
    quitApp: "Keluar Pavilion Space",
    clipboardHistory: "Riwayat Clipboard (Win+V)",
    taskManager: "Task Manager",
    snapLeft: "Tempel Kiri",
    snapRight: "Tempel Kanan",
    snapCenter: "Posisi Tengah",
    snapMaximize: "Maksimalkan Jendela",
    autoHideDock: "Auto-Hide Dock",
    showDesktop: "Tampilkan Desktop",
    nowPlaying: "Sedang Diputar",
    previousTrack: "Sebelumnya",
    playPause: "Putar / Jeda",
    nextTrack: "Berikutnya",
    systemMonitor: "Monitor Sistem",
    cpuUsage: "CPU",
    ramUsage: "Memori",
    topMemoryApps: "Aplikasi RAM Tertinggi",
    sound: "Suara",
    muted: "Bisu",
    mute: "Bisukan",
    unmute: "Bunyikan",
    display: "Layar",
    wifi: "Wi-Fi",
    connected: "Terhubung",
    disconnected: "Terputus",
    bluetooth: "Bluetooth",
    openSettings: "Pengaturan",
    autoHide: "Auto-Hide",
    startup: "Startup",
    enabled: "Aktif",
    on: "Nyala",
    off: "Mati",
    lockScreen: "Kunci Layar",
    weekdays: ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"],
    spotlightPlaceholder: "Aplikasi, hitung (25*4), unit (10km to mi), #hex, clip...",
    spotlightCalcLabel: "Kalkulator",
    spotlightNoMatch: "Tidak ada aplikasi cocok",
    systemTray: "System Tray",
    loading: "Memuat...",
    appsCount: (n) => `${n} aplikasi`,
    trayScanning: "Memindai aplikasi latar belakang...",
    trayEmpty: "Tidak ada ikon tray aktif",
    trayOpen: "Buka",
    trayQuit: "Tutup",
    winTray: "Tray Win",
    focus: "Focus",
    pomodoro: "Pomodoro",
    timer: "Timer",
    stopwatch: "Stopwatch",
    phaseFocus: "Fokus",
    phaseShort: "Rehat",
    phaseLong: "Panjang",
    sessionFocus: "Sesi Fokus",
    sessionShort: "Istirahat Singkat",
    sessionLong: "Istirahat Panjang",
    completedCount: (n) => `${n} selesai`,
    start: "Mulai",
    pause: "Jeda",
    reset: "Reset",
    lap: "Lap",
    ambientTitle: "Suara Fokus",
    autoFocus: "Auto Fokus",
    soundOff: "Mati",
    soundRain: "Hujan",
    soundWaves: "Ombak",
    soundFire: "Perapian",
    soundCafe: "Kafe",
    soundWhite: "White",
    volShort: "Vol",
    dockRestore: "Pulihkan",
    dockMinimize: "Kecilkan",
    dockClose: "Tutup",
    dockOpenNew: "Buka Baru",
    dockMinimizedTag: "Dikecilkan",
    recycleBin: "Recycle Bin",
  keepAwake: "Tetap Menyala",
  dockWindows: "Jendela Terbuka",
  quickNoteNew: "Catatan baru",
  spotCmdTag: "Perintah",
  spotCmdKeepAwake: "Aktifkan/Matikan Keep Awake",
  spotCmdCleanRam: "Bersihkan RAM Sistem",
  spotCmdMoodboard: "Buka Moodboard",
  spotCmdKana: "Buka Kana Pop",
  spotCmdSettings: "Buka Pengaturan",
  spotCmdTrash: "Buka Recycle Bin",
    dockFollowCursor: "Ikuti Monitor Kursor",
    dockFollowCursorDesc: "Pindahkan Dock otomatis ke monitor tempat kursor berada",
    dockPin: "Sematkan ke Dock",
    dockUnpin: "Lepas dari Dock",
    dockMinimized: "Diminimalkan",
    backupSection: "Auto-Backup Profil",
    backupFolder: "Folder Backup",
    backupFolderPlaceholder: "Default: Documents\\Pavilion Backups",
    backupAutoDaily: "Auto-Backup Harian",
    backupAutoDailyDesc: "Simpan pengaturan Pavilion, pin Dock, Catatan, Kana Pop SRS & Moodboard tiap 24 jam",
    backupNow: "Backup Sekarang",
    backupRunning: "Menyimpan...",
    backupFolderSaved: "Backup tersimpan",
    backupNever: "Belum pernah",
    backupLastAt: "Backup terakhir",
    startMenuTitle: "Start Menu",
  winKeyHookLabel: "Tombol Windows buka Start Pavilion",
  winKeyHookHint: "Tap tunggal membuka Pavilion; shortcut Win+D/E/R tetap normal",
    startMenuSearch: "Cari aplikasi, pengaturan, dan dokumen",
    startMenuPinned: "Disematkan",
    startMenuRecent: "Terbaru",
    startMenuAllApps: "Semua aplikasi",
    startMenuShowAll: "Tampilkan semua",
    startMenuShowLess: "Ringkas",
    startMenuPin: "Sematkan ke Start",
    startMenuUnpin: "Lepas dari Start",
    startMenuHome: "Beranda",
    startMenuDocuments: "Dokumen",
    startMenuPictures: "Gambar",
    startMenuDownloads: "Unduhan",
    startMenuOpenFolder: "Buka di Explorer",
    startMenuNoRecent: "Belum ada file terbaru",
    startMenuNoMatches: "Tidak ada aplikasi atau dokumen yang cocok",
    startMenuRecentlyAdded: "Baru ditambahkan",
    startMenuPowerLock: "Kunci",
    startMenuPowerSleep: "Tidur",
    startMenuPowerRestart: "Mulai ulang",
    startMenuPowerShutdown: "Matikan",
    startMenuPowerQuit: "Keluar Pavilion",
    settingsHeading: "Pavilion Settings",
    tabGeneral: "Umum",
    tabAppearance: "Tampilan",
    tabSystem: "Sistem",
    tabDock: "Dock",
    dockSubtitle: "Cara memunculkan Dock, ukuran ikon, magnifikasi, dan aplikasi default",
    dockLivePreviewTitle: "LIVE DOCK PREVIEW",
    dockTriggerTitle: "Cara Munculkan Dock",
    dockTriggerHover: "Hover Tepi",
    dockTriggerHoverDesc: "Arahkan kursor ke tepi bawah",
    dockTriggerDodge: "Smart Dodge (Otomatis)",
    dockTriggerDodgeDesc: "Minggir saat tertutupi jendela",
    dockTriggerAlways: "Selalu Tampil",
    dockTriggerAlwaysDesc: "Tetap tampil kecuali fullscreen",
    dockHideDelayLabel: "Jeda Sembunyi Dock",
    dockHideDelayDesc: "Waktu tunggu sebelum Dock bersembunyi saat kursor menjauh",
    dockIconSizingTitle: "UKURAN IKON & MAGNIFIKASI",
    dockIconPxLabel: "Ukuran Ikon Dock",
    dockMaxZoomPxLabel: "Ukuran Zoom Maksimal",
    dockDefaultAppsTitle: "APLIKASI DEFAULT DOCK",
    dockDefaultBrowser: "Browser Default",
    dockDefaultBrowserDesc: "Otomatis mengikuti browser default Windows atau pilih manual",
    dockDefaultFiles: "File Manager Default",
    dockDefaultFilesDesc: "Otomatis pakai File Explorer atau pilih file manager lain",
    dockDefaultTerminal: "Terminal Default",
    dockDefaultTerminalDesc: "Dipakai untuk peluncuran cepat terminal dari Dock",
    dockDefaultMusic: "Pemutar Musik Default",
    dockDefaultMusicDesc: "Kosong secara default atau pilih pemutar musik terpasang",
    dockDefaultEditor: "Editor Catatan / Kode",
    dockDefaultEditorDesc: "Pilih editor catatan atau kode favoritmu",
    dockDefaultAuto: "Otomatis (Sistem)",
    dockDefaultManual: "Belum diatur (Manual)",
    displayRefreshLabel: "Refresh Rate",
    animationFpsLabel: "FPS Animasi",
    animationFpsDesc: "Ikuti refresh rate monitor secara otomatis atau pilih target FPS",
    animationFpsAuto: "Otomatis (Hz Monitor)",
    displayIdentifyBtn: "Identifikasi",
    displayClickHint: "Klik salah satu layar di atas untuk melihat detail, ubah refresh rate, atau rotasi",
    displayOrientationLabel: "Orientasi Layar",
    displayOrientLandscape: "Lanskap",
    displayOrientPortrait: "Potret",
    displayOrientLandscapeFlip: "Lanskap (Terbalik)",
    displayOrientPortraitFlip: "Potret (Terbalik)",
    displayBrightnessLabel: "Kecerahan Layar",
    displayNightLightBtn: "Night Light",
    displayHdrBtn: "HDR & Warna",
    tabDisplay: "Layar",
    displaySubtitle: "Monitor terdeteksi, resolusi, skala DPI, & tata letak",
    displayRefreshBtn: "Muat ulang",
    displayPrimaryBadge: "Utama",
    displaySecondaryBadge: "Sekunder",
    displayResolutionLabel: "Resolusi",
    displayLogicalLabel: "Logis",
    displayScaleLabel: "Skala",
    displayPositionLabel: "Posisi",
    displayNoneFound: "Tidak ada monitor terdeteksi.",
    displayOpenWinSettings: "Pengaturan Layar Windows",
    resetDefault: "Reset Default",
    quitPavilionBtn: "Keluar Pavilion",
    languageLabel: "Bahasa",
    languageDesc: "Bahasa tampilan untuk seluruh Pavilion Space",
    autoHideDockDesc: "Sembunyikan Dock otomatis saat tidak dipakai",
    dockMagLabel: "Dock Magnification",
    dockMagDesc: "Efek gelombang membesar saat kursor di atas ikon",
    dockSizeLabel: "Ukuran Ikon Dock",
    dockSizeDesc: "Pilih ukuran ikon kecil, normal, atau besar",
    genieLabel: "Animasi Genie",
    genieDesc: "Efek minimize & restore 60 FPS ala macOS",
    autostartLabel: "Mulai saat Login",
    autostartDesc: "Jalankan Pavilion Space otomatis saat Windows menyala",
    themeLabel: "Tema",
    themeDesc: "Gaya warna untuk Top Bar, Dock, dan panel",
    themeDark: "Gelap",
    themeGlass: "Kaca",
    themeLight: "Terang",
    accentLabel: "Warna Aksen",
    accentDesc: "Warna indikator aktif, toggle, dan slider",
    opacityLabel: "Transparansi",
    dockStyleLabel: "Gaya Sudut Dock",
    dockStyleDesc: "Kelengkungan sudut Dock bawah",
    styleRound: "Bulat",
    stylePill: "Kapsul",
    styleSharp: "Tegas",
    clock24hLabel: "Format Jam 24 Jam",
    clock24hDesc: "Gunakan format 00:00–23:59 di Top Bar",
    showDateLabel: "Tampilkan Tanggal",
    showDateDesc: "Tampilkan tanggal di sebelah jam Top Bar",
    netSpeedLabel: "Speed Jaringan di Top Bar",
    netSpeedDesc: "Tampilkan kecepatan internet real-time",
    reduceMotionLabel: "Mode Hemat (Reduce Motion)",
    reduceMotionDesc: "Matikan efek blur & transisi untuk hemat GPU/baterai",
  appMixer: "Mixer Aplikasi",
  noAudioApps: "Belum ada aplikasi bersuara",
  workspaceMode: "Mode Ruang Kerja",
  modeDefault: "Normal",
  modeWork: "Kerja",
  modeGaming: "Gaming",
  modeStudy: "Belajar",
  modeDefaultDesc: "Tampilan & efek standar",
  modeWorkDesc: "Timer fokus siap ? Kana Pop dijeda",
  modeGamingDesc: "Tanpa blur/Genie ? RAM dibersihkan ? Kana Pop dijeda",
  modeStudyDesc: "Kana Pop aktif ? Suara hujan lembut",
  minimizeWin: "Kecilkan",
  maximizeWin: "Perbesar",
  restoreWin: "Pulihkan",
  closeWin: "Tutup",
  mergeTitlebarLabel: "Gabungkan Title Bar saat Maximize",
  mergeTitlebarDesc: "Sembunyikan title bar app Win32 saat layar penuh agar menyatu dengan Top Bar",
  autohideTopbarTabbedLabel: "Auto-Hide Top Bar di App Bertab",
  autohideTopbarTabbedDesc: "Sembunyikan Top Bar otomatis saat Chrome, Explorer, atau VS Code di-maximize (arahkan ke tepi atas untuk muncul)",
  storageLabel: "Penyimpanan",
  batteryRemaining: "Sisa Baterai",
  matchWindowsAccent: "Ikuti Windows",
  updatesLabel: "Pembaruan Aplikasi",
  updatesDesc: "Buka halaman GitHub Pavilion Space untuk cek rilis terbaru",
  checkUpdatesBtn: "Cek di GitHub",
    tabShortcuts: "Pintasan",
    searchSettingsPlaceholder: "Cari pengaturan...",
    searchNoResults: "Pengaturan tidak ditemukan",
    spotlightHotkeyLabel: "Hotkey Spotlight",
    spotlightHotkeyDesc: "Pintasan keyboard global untuk membuka Spotlight dari app mana pun",
    hotkeyOff: "Nonaktif",
    shortcutsRefTitle: "Referensi Cepat",
    shortcutOpenSpotlight: "Buka / tutup Spotlight",
    shortcutQuickMath: "Kalkulator cepat di dalam Spotlight (misal 24*18)",
    shortcutClosePopover: "Tutup popover Top Bar yang aktif",
    shortcutWindowControls: "Minimize, maximize, atau tutup app aktif di Top Bar",
    topBarWidgetsTitle: "Widget Top Bar",
    showFocusPillLabel: "Tombol Focus Timer",
    showFocusPillDesc: "Tampilkan tombol Pomodoro, timer, stopwatch & suara fokus",
    showKanaPopLabel: "Kana Pop (\u3042)",
    showKanaPopDesc: "Tampilkan pintasan minigame belajar bahasa Jepang di Top Bar",
    showWorkspacePillLabel: "Badge Mode Workspace",
    showWorkspacePillDesc: "Tampilkan pill mode Kerja / Gaming / Belajar saat aktif",
    showWindowControlsLabel: "Kontrol Jendela Aktif (\u2014 \u25a1 \u00d7)",
    showWindowControlsDesc: "Mode pintar: tampilkan tombol minimize, maximize, dan tutup di Top Bar hanya saat title bar app tergabung (tanpa tombol dobel)",
    showQuickNoteLabel: "Catatan Cepat",
    showQuickNoteDesc: "Tampilkan scratchpad ringan di Top Bar",
    quickNoteTitle: "Catatan Cepat",
    quickNotePlaceholder: "Tulis catatan cepat... (tersimpan otomatis)",
    quickNoteCopy: "Salin",
    quickNoteCopied: "Tersalin",
    quickNoteClear: "Hapus",
    spotlightClipTitle: "Clipboard",
    spotlightClipOpen: "Buka Riwayat (Win+V)",
    spotlightClipRead: "Pratinjau teks saat ini",
    spotlightClipEmpty: "Clipboard kosong atau bukan teks",
    spotlightClipBlocked: "Akses baca clipboard diblokir izin WebView",
    showActiveAppLabel: "Nama Aplikasi Aktif",
    showActiveAppDesc: "Tampilkan judul aplikasi yang sedang aktif di sisi kiri",
    themePresetsLabel: "Preset Tema Cepat",
    themePresetsDesc: "Terapkan kombinasi tema, aksen, dan opacity sekaligus dalam 1 klik",
    customColorLabel: "Kustom",
    trimRamLabel: "Optimasi Memori",
    trimRamDesc: "Bebaskan working-set RAM Rust & WebView yang sedang tidak dipakai",
    trimRamBtn: "Rapikan RAM",
    trimRamDone: "Selesai!",
    titlebarExclusionsLabel: "Pengecualian Merge Title Bar",
    titlebarExclusionsDesc: "Lewati penghapusan title bar bawaan untuk proses app ini (misal obs64.exe)",
    titlebarExclusionsPlaceholder: "Nama exe app (misal obs64.exe)",
    addBtn: "Tambah",
    noExclusionsYet: "Belum ada aplikasi yang dikecualikan",
    quickTools: "Alat Cepat",
    quickKana: "Kana",
    quickNoteShort: "Catatan",
    quickMic: "Mik",
    quickMoodboard: "Moodboard",
    audioOutputFallback: "Output Audio",
    sectionDock: "Dock",
    sectionMotionStartup: "Animasi & Startup",
    sectionThemeGlass: "Tema & Kaca",
    hideCustomTitlebarLabel: "Sembunyikan Title Bar Kustom",
    hideCustomTitlebarDesc: "Gabungkan title bar PWA / Electron (mis. Gemini) di balik Top Bar saat dimaksimalkan",
    customTitlebarOffsetLabel: "Tinggi Offset Title Bar",
    customTitlebarOffsetDesc: "Tinggi area yang disembunyikan di balik Top Bar (geser jika masih ada garis tipis)",
    customTitlebarAppsLabel: "Daftar App Title Bar Kustom",
    customTitlebarAppsDesc: "Nama proses atau judul jendela untuk digabung ke Top Bar (mis. gemini, whatsapp, spotify)",
    customTitlebarAppsPlaceholder: "Nama app atau judul jendela (mis. gemini)",
    noCustomTitlebarApps: "Belum ada aplikasi ditambahkan",
    summaryAutoHide: "Sembunyi otomatis",
    summarySpotlight: "Spotlight",
    blurLabel: "Intensitas Blur",
    topbarScaleLabel: "Skala Teks Top Bar",
    topbarScaleDesc: "Atur ukuran teks dan ikon Top Bar sesuai resolusi layar",
    scaleCompact: "Rapat",
    scaleNormal: "Normal",
    scaleLarge: "Besar",
    clockSecondsLabel: "Tampilkan Detik",
    clockSecondsDesc: "Tampilkan detik berjalan pada jam Top Bar",
    showWeekdayLabel: "Tampilkan Nama Hari",
    showWeekdayDesc: "Sertakan nama hari singkat di samping tanggal",
    livePreviewLabel: "Pratinjau Langsung",
    resetTabBtn: "Reset Tab",
    diagnosticsLabel: "Diagnostik",
    diagnosticsDesc: (ver, res, dpr) => `Pavilion v${ver} · ${res} @ ${dpr}x DPI`,
    openKanaPopBtn: "Buka Kana Pop",
    hideTaskbarLabel: "Sembunyikan Taskbar Windows",
    hideTaskbarDesc: "Matikan kapan saja untuk memulihkan taskbar bawaan",
    genieSpeedLabel: "Kecepatan Animasi Genie",
    genieSpeedDesc: "Durasi animasi minimize & restore",
    speedFast: "Cepat",
    speedNormal: "Normal",
    speedSmooth: "Halus",
    dockDelayLabel: "Delay Muncul Dock",
    dockDelayDesc: "Jeda saat kursor menyentuh tepi bawah layar",
    delayInstant: "Instan",
    showNowPlayingLabel: "Now Playing di Top Bar",
    showNowPlayingDesc: "Tampilkan kontrol media di tengah Top Bar",
    backupLabel: "Backup Pengaturan",
    backupFormat: "Format JSON",
    backupSaved: "Tersimpan",
    backupLoaded: "Dimuat",
    backupInvalid: "File tidak valid",
    exportJson: "Export JSON",
    importJson: "Import JSON",
    restartLabel: "Restart Pavilion Space",
    restartDesc: "Muat ulang shell (mis. setelah ganti DPI/resolusi)",
    restartBtn: "Restart",
    appMenusAria: "Menu aplikasi",
    adjustVolume: "Atur Volume",
    batteryLabel: (pct, charging) => (charging ? `Baterai ${pct}% (Mengisi daya)` : `Baterai ${pct}%`),
    windowsSettings: "Pengaturan Windows",
    openRecycleBin: "Buka Recycle Bin",
    launchAtStartup: "Mulai saat Login",
    fileExplorer: "File Explorer",
    terminalApp: "Terminal",
    playing: "Diputar",
    paused: "Dijeda",
    loadingProcesses: "Memuat data proses…",
    openTaskManager: "Buka Task Manager...",
    cleanRamBtn: "Bersihkan RAM",
    cleaningRam: "Membersihkan RAM...",
    ramFreed: "Dibebaskan",
    wifiNotConnected: "Tidak terhubung ke Wi-Fi",
    networkSettings: "Pengaturan Jaringan...",
    displayBrightnessAria: "Kecerahan Layar",
    lockShort: "Kunci",
    trayTileHint: (label) => `${label} (Klik kiri: Buka • Klik kanan: Opsi)`,
    trayHoverHint: "Klik kanan ikon untuk keluar",
    winTrayTooltip: "Buka System Tray bawaan Windows (USB Eject, dll.)",
    prevMonth: "Bulan sebelumnya",
    nextMonth: "Bulan berikutnya",
    backToToday: "Kembali ke hari ini",
    minutesShort: "m",
  },
  ja: {
    quitPavilionTitle: "Pavilion Space を終了",
    systemMonitorTitle: "システムモニター (CPU・メモリ・通信)",
    micMutedAria: "マイクはミュート中",
    micActiveAria: "マイクは有効",
    unmuteMic: "マイクのミュートを解除",
    muteMic: "マイクをミュート",
    focusTitle: "フォーカス — ポモドーロ・タイマー・環境音",
    spotlightTitle: "Spotlight 検索",
    trayTitle: "システムトレイ",
    controlCenterTitle: "コントロールセンター",
    settingsTitle: "Pavilion 設定",
    notificationsTitle: "通知センター (Win+N)",
    calendarTitle: "カレンダーを開く",
    menuFile: "ファイル",
    menuEdit: "編集",
    menuView: "表示",
    menuApps: "アプリ",
    newExplorer: "エクスプローラーを開く",
    openTerminal: "ターミナルを開く",
    openNotes: "メモを開く",
    quitApp: "Pavilion Space を終了",
    clipboardHistory: "クリップボード履歴 (Win+V)",
    taskManager: "タスクマネージャー",
    snapLeft: "左にスナップ",
    snapRight: "右にスナップ",
    snapCenter: "中央に配置",
    snapMaximize: "ウィンドウを最大化",
    autoHideDock: "Dock を自動で隠す",
    showDesktop: "デスクトップを表示",
    nowPlaying: "再生中",
    previousTrack: "前へ",
    playPause: "再生 / 一時停止",
    nextTrack: "次へ",
    systemMonitor: "システムモニター",
    cpuUsage: "CPU",
    ramUsage: "メモリ",
    topMemoryApps: "メモリ使用量上位",
    sound: "サウンド",
    muted: "ミュート",
    mute: "ミュート",
    unmute: "ミュート解除",
    display: "ディスプレイ",
    wifi: "Wi-Fi",
    connected: "接続済み",
    disconnected: "未接続",
    bluetooth: "Bluetooth",
    openSettings: "設定",
    autoHide: "自動非表示",
    startup: "自動起動",
    enabled: "有効",
    on: "オン",
    off: "オフ",
    lockScreen: "画面をロック",
    weekdays: ["日", "月", "火", "水", "木", "金", "土"],
    spotlightPlaceholder: "アプリを検索または計算 (例: 25*4)...",
    spotlightCalcLabel: "計算機",
    spotlightNoMatch: "一致するアプリがありません",
    systemTray: "システムトレイ",
    loading: "読み込み中...",
    appsCount: (n) => `${n} 件`,
    trayScanning: "バックグラウンドアプリを検索中...",
    trayEmpty: "アクティブなトレイアイコンはありません",
    trayOpen: "開く",
    trayQuit: "終了",
    winTray: "Win トレイ",
    focus: "フォーカス",
    pomodoro: "ポモドーロ",
    timer: "タイマー",
    stopwatch: "計測",
    phaseFocus: "集中",
    phaseShort: "休憩",
    phaseLong: "長休憩",
    sessionFocus: "集中セッション",
    sessionShort: "小休憩",
    sessionLong: "長い休憩",
    completedCount: (n) => `${n} 回完了`,
    start: "開始",
    pause: "一時停止",
    reset: "リセット",
    lap: "ラップ",
    ambientTitle: "環境音",
    autoFocus: "集中時自動",
    soundOff: "オフ",
    soundRain: "雨音",
    soundWaves: "波音",
    soundFire: "焚き火",
    soundCafe: "カフェ",
    soundWhite: "ホワイト",
    volShort: "音量",
    dockRestore: "元に戻す",
    dockMinimize: "最小化",
    dockClose: "閉じる",
    dockOpenNew: "新しく開く",
    dockMinimizedTag: "最小化中",
    recycleBin: "ごみ箱",
  keepAwake: "スリープ防止",
  dockWindows: "開いているウィンドウ",
  quickNoteNew: "新規メモ",
  spotCmdTag: "コマンド",
  spotCmdKeepAwake: "スリープ防止を切替",
  spotCmdCleanRam: "メモリを解放",
  spotCmdMoodboard: "Moodboard を開く",
  spotCmdKana: "Kana Pop を開く",
  spotCmdSettings: "設定を開く",
  spotCmdTrash: "ごみ箱を開く",
    dockFollowCursor: "カーソルのモニターに追従",
    dockFollowCursorDesc: "カーソルがあるモニターへDockを自動移動",
    dockPin: "Dockに固定",
    dockUnpin: "Dockから固定解除",
    dockMinimized: "最小化",
    backupSection: "プロファイル自動バックアップ",
    backupFolder: "バックアップフォルダ",
    backupFolderPlaceholder: "既定: Documents\\Pavilion Backups",
    backupAutoDaily: "毎日自動バックアップ",
    backupAutoDailyDesc: "設定・Dock・メモ・Kana Pop SRS・Moodboardを24時間ごとに保存",
    backupNow: "今すぐバックアップ",
    backupRunning: "保存中...",
    backupFolderSaved: "保存完了",
    backupNever: "未実行",
    backupLastAt: "最終バックアップ",
    startMenuTitle: "スタートメニュー",
  winKeyHookLabel: "WindowsキーでPavilionスタート",
  winKeyHookHint: "単押しでPavilion、Win+D/E/Rは通常通り",
    startMenuSearch: "アプリ・設定・ドキュメントを検索",
    startMenuPinned: "ピン留め",
    startMenuRecent: "最近",
    startMenuAllApps: "すべてのアプリ",
    startMenuShowAll: "すべて表示",
    startMenuShowLess: "折りたたむ",
    startMenuPin: "スタートに固定",
    startMenuUnpin: "固定解除",
    startMenuHome: "ホーム",
    startMenuDocuments: "ドキュメント",
    startMenuPictures: "ピクチャ",
    startMenuDownloads: "ダウンロード",
    startMenuOpenFolder: "Explorerで開く",
    startMenuNoRecent: "最近の項目はありません",
    startMenuNoMatches: "一致する項目がありません",
    startMenuRecentlyAdded: "最近追加",
    startMenuPowerLock: "ロック",
    startMenuPowerSleep: "スリープ",
    startMenuPowerRestart: "再起動",
    startMenuPowerShutdown: "シャットダウン",
    startMenuPowerQuit: "Pavilionを終了",
    settingsHeading: "Pavilion 設定",
    tabGeneral: "一般",
    tabAppearance: "外観",
    tabSystem: "システム",
    tabDock: "Dock",
    dockSubtitle: "Dock\u306e\u8868\u793a\u65b9\u6cd5\u3001\u30a2\u30a4\u30b3\u30f3\u30b5\u30a4\u30ba\u3001\u62e1\u5927\u8868\u793a\u3001\u65e2\u5b9a\u30a2\u30d7\u30ea",
    dockLivePreviewTitle: "LIVE DOCK PREVIEW",
    dockTriggerTitle: "Dock\u306e\u8868\u793a\u30e2\u30fc\u30c9",
    dockTriggerHover: "\u7aef\u30db\u30d0\u30fc",
    dockTriggerHoverDesc: "\u753b\u9762\u4e0b\u7aef\u306b\u30ab\u30fc\u30bd\u30eb\u3092\u79fb\u52d5",
    dockTriggerDodge: "\u30b9\u30de\u30fc\u30c8\u56de\u907f",
    dockTriggerDodgeDesc: "\u30a6\u30a3\u30f3\u30c9\u30a6\u3068\u91cd\u306a\u308b\u6642\u3060\u3051\u96a0\u3059",
    dockTriggerAlways: "\u5e38\u306b\u8868\u793a",
    dockTriggerAlwaysDesc: "\u5168\u753b\u9762\u4ee5\u5916\u306f\u5e38\u306b\u8868\u793a",
    dockHideDelayLabel: "Dock\u975e\u8868\u793a\u306e\u9045\u5ef6",
    dockHideDelayDesc: "\u30ab\u30fc\u30bd\u30eb\u304c\u96e2\u308c\u3066\u304b\u3089\u96a0\u308c\u308b\u307e\u3067\u306e\u5f85\u6a5f\u6642\u9593",
    dockIconSizingTitle: "\u30a2\u30a4\u30b3\u30f3\u30b5\u30a4\u30ba\u3068\u62e1\u5927",
    dockIconPxLabel: "Dock\u30a2\u30a4\u30b3\u30f3\u30b5\u30a4\u30ba",
    dockMaxZoomPxLabel: "\u6700\u5927\u30ba\u30fc\u30e0\u30b5\u30a4\u30ba",
    dockDefaultAppsTitle: "DOCK\u306e\u65e2\u5b9a\u30a2\u30d7\u30ea",
    dockDefaultBrowser: "\u65e2\u5b9a\u306e\u30d6\u30e9\u30a6\u30b6",
    dockDefaultBrowserDesc: "Windows\u65e2\u5b9a\u30d6\u30e9\u30a6\u30b6\u307e\u305f\u306f\u624b\u52d5\u9078\u629e",
    dockDefaultFiles: "\u65e2\u5b9a\u306e\u30d5\u30a1\u30a4\u30eb\u7ba1\u7406",
    dockDefaultFilesDesc: "\u30a8\u30af\u30b9\u30d7\u30ed\u30fc\u30e9\u30fc\u307e\u305f\u306f\u30ab\u30b9\u30bf\u30e0\u30a2\u30d7\u30ea",
    dockDefaultTerminal: "\u65e2\u5b9a\u306e\u30bf\u30fc\u30df\u30ca\u30eb",
    dockDefaultTerminalDesc: "Dock\u304b\u3089\u306e\u30bf\u30fc\u30df\u30ca\u30eb\u8d77\u52d5\u306b\u4f7f\u7528",
    dockDefaultMusic: "\u65e2\u5b9a\u306e\u97f3\u697d\u30d7\u30ec\u30fc\u30e4\u30fc",
    dockDefaultMusicDesc: "\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u6e08\u307f\u306e\u97f3\u697d\u30a2\u30d7\u30ea\u3092\u9078\u629e",
    dockDefaultEditor: "\u30e1\u30e2 / \u30b3\u30fc\u30c9\u30a8\u30c7\u30a3\u30bf",
    dockDefaultEditorDesc: "\u4f7f\u7528\u3059\u308b\u30a8\u30c7\u30a3\u30bf\u3092\u9078\u629e",
    dockDefaultAuto: "\u81ea\u52d5 (\u30b7\u30b9\u30c6\u30e0)",
    dockDefaultManual: "\u672a\u8a2d\u5b9a (\u624b\u52d5)",
    displayRefreshLabel: "\u30ea\u30d5\u30ec\u30c3\u30b7\u30e5\u30ec\u30fc\u30c8",
    animationFpsLabel: "\u30a2\u30cb\u30e1\u30fc\u30b7\u30e7\u30f3 FPS",
    animationFpsDesc: "\u30e2\u30cb\u30bf\u30fc\u306e\u30ea\u30d5\u30ec\u30c3\u30b7\u30e5\u30ec\u30fc\u30c8\u306b\u81ea\u52d5\u540c\u671f\u3001\u307e\u305f\u306f\u56fa\u5b9aFPS\u3092\u6307\u5b9a",
    animationFpsAuto: "\u81ea\u52d5 (\u30e2\u30cb\u30bf\u30fcHz)",
    displayIdentifyBtn: "\u8b58\u5225",
    displayClickHint: "\u4e0a\u306e\u30c7\u30a3\u30b9\u30d7\u30ec\u30a4\u3092\u30af\u30ea\u30c3\u30af\u3057\u3066\u30ea\u30d5\u30ec\u30c3\u30b7\u30e5\u30ec\u30fc\u30c8\u3084\u5411\u304d\u3092\u8a2d\u5b9a",
    displayOrientationLabel: "\u753b\u9762\u306e\u5411\u304d",
    displayOrientLandscape: "\u6a2a",
    displayOrientPortrait: "\u7e26",
    displayOrientLandscapeFlip: "\u6a2a (\u53cd\u8ee2)",
    displayOrientPortraitFlip: "\u7e26 (\u53cd\u8ee2)",
    displayBrightnessLabel: "\u753b\u9762\u306e\u660e\u308b\u3055",
    displayNightLightBtn: "\u591c\u9593\u30e2\u30fc\u30c9",
    displayHdrBtn: "HDR \u3068\u30ab\u30e9\u30fc",
    tabDisplay: "ディスプレイ",
    displaySubtitle: "検出されたモニター、解像度、DPIスケール、配置",
    displayRefreshBtn: "更新",
    displayPrimaryBadge: "メイン",
    displaySecondaryBadge: "サブ",
    displayResolutionLabel: "解像度",
    displayLogicalLabel: "論理",
    displayScaleLabel: "スケール",
    displayPositionLabel: "位置",
    displayNoneFound: "モニターが検出されませんでした。",
    displayOpenWinSettings: "Windowsディスプレイ設定",
    resetDefault: "初期設定に戻す",
    quitPavilionBtn: "Pavilion を終了",
    languageLabel: "言語",
    languageDesc: "Pavilion Space 全体の表示言語",
    autoHideDockDesc: "未使用時に Dock を自動で隠します",
    dockMagLabel: "Dock 拡大効果",
    dockMagDesc: "ホバー時にアイコンを滑らかに拡大します",
    dockSizeLabel: "Dock アイコンサイズ",
    dockSizeDesc: "アイコンの大きさを選択します",
    genieLabel: "ジニーアニメーション",
    genieDesc: "macOS 風の 60 FPS 最小化・復元エフェクト",
    autostartLabel: "ログイン時に起動",
    autostartDesc: "Windows 起動時に自動で開始します",
    themeLabel: "テーマ",
    themeDesc: "トップバー・Dock・パネルの配色",
    themeDark: "ダーク",
    themeGlass: "グラス",
    themeLight: "ライト",
    accentLabel: "アクセントカラー",
    accentDesc: "スイッチやスライダーの強調色",
    opacityLabel: "不透明度",
    dockStyleLabel: "Dock の角丸スタイル",
    dockStyleDesc: "下部 Dock の角の形状を選択します",
    styleRound: "標準",
    stylePill: "丸型",
    styleSharp: "シャープ",
    clock24hLabel: "24時間表示",
    clock24hDesc: "トップバーの時計を 00:00–23:59 で表示",
    showDateLabel: "日付を表示",
    showDateDesc: "時計の横に日付を表示します",
    netSpeedLabel: "通信速度を表示",
    netSpeedDesc: "リアルタイムの送受信速度を表示します",
    reduceMotionLabel: "視差効果を減らす（省電力）",
    reduceMotionDesc: "ぼかしやアニメーションを無効化します",
  appMixer: "??????",
  noAudioApps: "?????????????",
  workspaceMode: "??????????",
  modeDefault: "??",
  modeWork: "??",
  modeGaming: "???",
  modeStudy: "??",
  modeDefaultDesc: "?????????????",
  modeWorkDesc: "???????? ? Kana Pop????",
  modeGamingDesc: "????Genie????????",
  modeStudyDesc: "Kana Pop????????",
  minimizeWin: "???",
  maximizeWin: "???",
  restoreWin: "????",
  closeWin: "???",
  mergeTitlebarLabel: "??????????????",
  mergeTitlebarDesc: "??????????????????????????????",
  autohideTopbarTabbedLabel: "??????????????????????",
  autohideTopbarTabbedDesc: "Chrome?VS Code??????????????????????",
  storageLabel: "?????",
  batteryRemaining: "???????",
  matchWindowsAccent: "Windows?????",
  updatesLabel: "????????",
  updatesDesc: "GitHub?Pavilion Space??????????",
  checkUpdatesBtn: "GitHub\u3092\u78ba\u8a8d",
    tabShortcuts: "\u30b7\u30e7\u30fc\u30c8\u30ab\u30c3\u30c8",
    searchSettingsPlaceholder: "\u8a2d\u5b9a\u3092\u691c\u7d22...",
    searchNoResults: "\u4e00\u81f4\u3059\u308b\u8a2d\u5b9a\u304c\u3042\u308a\u307e\u305b\u3093",
    spotlightHotkeyLabel: "Spotlight \u30db\u30c3\u30c8\u30ad\u30fc",
    spotlightHotkeyDesc: "\u3069\u306e\u30a2\u30d7\u30ea\u304b\u3089\u3067\u3082 Spotlight \u3092\u958b\u304f\u30b7\u30e7\u30fc\u30c8\u30ab\u30c3\u30c8",
    hotkeyOff: "\u30aa\u30d5",
    shortcutsRefTitle: "\u30af\u30a4\u30c3\u30af\u30ea\u30d5\u30a1\u30ec\u30f3\u30b9",
    shortcutOpenSpotlight: "Spotlight \u3092\u958b\u304f / \u9589\u3058\u308b",
    shortcutQuickMath: "Spotlight \u5185\u306e\u30af\u30a4\u30c3\u30af\u96fb\u5353 (\u4f8b: 24*18)",
    shortcutClosePopover: "\u958b\u3044\u3066\u3044\u308b\u30dd\u30c3\u30d7\u30aa\u30fc\u30d0\u30fc\u3092\u9589\u3058\u308b",
    shortcutWindowControls: "\u30c8\u30c3\u30d7\u30d0\u30fc\u3067\u30a6\u30a3\u30f3\u30c9\u30a6\u3092\u6700\u5c0f\u5316\u30fb\u6700\u5927\u5316\u30fb\u9589\u3058\u308b",
    topBarWidgetsTitle: "\u30c8\u30c3\u30d7\u30d0\u30fc\u30a6\u30a3\u30b8\u30a7\u30c3\u30c8",
    showFocusPillLabel: "\u30d5\u30a9\u30fc\u30ab\u30b9\u30bf\u30a4\u30de\u30fc",
    showFocusPillDesc: "\u30dd\u30e2\u30c9\u30fc\u30ed\u30fb\u30bf\u30a4\u30de\u30fc\u30fb\u74b0\u5883\u97f3\u30dc\u30bf\u30f3\u3092\u8868\u793a",
    showKanaPopLabel: "Kana Pop (\u3042)",
    showKanaPopDesc: "\u65e5\u672c\u8a9e\u5b66\u7fd2\u30df\u30cb\u30b2\u30fc\u30e0\u306e\u30dc\u30bf\u30f3\u3092\u8868\u793a",
    showWorkspacePillLabel: "\u30ef\u30fc\u30af\u30b9\u30da\u30fc\u30b9\u30e2\u30fc\u30c9",
    showWorkspacePillDesc: "\u4ed5\u4e8b\u30fb\u30b2\u30fc\u30e0\u30fb\u5b66\u7fd2\u30e2\u30fc\u30c9\u306e\u30d0\u30c3\u30b8\u3092\u8868\u793a",
    showWindowControlsLabel: "\u30a6\u30a3\u30f3\u30c9\u30a6\u64cd\u4f5c\u30dc\u30bf\u30f3 (\u2014 \u25a1 \u00d7)",
    showWindowControlsDesc: "Windows \u6a19\u6e96\u306e\u6700\u5c0f\u5316\u30fb\u6700\u5927\u5316\u30fb\u9589\u3058\u308b\u30dc\u30bf\u30f3\u3092\u8868\u793a",
    showQuickNoteLabel: "\u30af\u30a4\u30c3\u30af\u30e1\u30e2",
    showQuickNoteDesc: "\u30c8\u30c3\u30d7\u30d0\u30fc\u306b\u8efd\u91cf\u30e1\u30e2\u3092\u8868\u793a",
    quickNoteTitle: "\u30af\u30a4\u30c3\u30af\u30e1\u30e2",
    quickNotePlaceholder: "\u30e1\u30e2\u3092\u5165\u529b... (\u81ea\u52d5\u4fdd\u5b58)",
    quickNoteCopy: "\u30b3\u30d4\u30fc",
    quickNoteCopied: "\u30b3\u30d4\u30fc\u6e08",
    quickNoteClear: "\u30af\u30ea\u30a2",
    spotlightClipTitle: "\u30af\u30ea\u30c3\u30d7\u30dc\u30fc\u30c9",
    spotlightClipOpen: "\u5c65\u6b74\u3092\u958b\u304f (Win+V)",
    spotlightClipRead: "\u73fe\u5728\u306e\u30c6\u30ad\u30b9\u30c8\u3092\u8868\u793a",
    spotlightClipEmpty: "\u30af\u30ea\u30c3\u30d7\u30dc\u30fc\u30c9\u304c\u7a7a\u3067\u3059",
    spotlightClipBlocked: "\u8aad\u307f\u53d6\u308a\u304c\u30d6\u30ed\u30c3\u30af\u3055\u308c\u307e\u3057\u305f",
    showActiveAppLabel: "\u30a2\u30af\u30c6\u30a3\u30d6\u30a2\u30d7\u30ea\u540d",
    showActiveAppDesc: "\u5de6\u5074\u306b\u73fe\u5728\u306e\u30a2\u30d7\u30ea\u540d\u3092\u8868\u793a",
    themePresetsLabel: "\u30af\u30a4\u30c3\u30af\u30c6\u30fc\u30de\u30d7\u30ea\u30bb\u30c3\u30c8",
    themePresetsDesc: "\u30c6\u30fc\u30de\u30fb\u30a2\u30af\u30bb\u30f3\u30c8\u30fb\u900f\u660e\u5ea6\u3092\u30ef\u30f3\u30af\u30ea\u30c3\u30af\u3067\u9069\u7528",
    customColorLabel: "\u30ab\u30b9\u30bf\u30e0",
    trimRamLabel: "\u30e1\u30e2\u30ea\u6700\u9069\u5316",
    trimRamDesc: "\u672a\u4f7f\u7528\u306e\u30ef\u30fc\u30ad\u30f3\u30b0\u30bb\u30c3\u30c8\u30e1\u30e2\u30ea\u3092\u5373\u5ea7\u306b\u89e3\u653e",
    trimRamBtn: "RAM \u3092\u6700\u9069\u5316",
    trimRamDone: "\u5b8c\u4e86!",
    titlebarExclusionsLabel: "\u30bf\u30a4\u30c8\u30eb\u30d0\u30fc\u7d71\u5408\u306e\u9664\u5916\u30ea\u30b9\u30c8",
    titlebarExclusionsDesc: "\u6307\u5b9a\u3057\u305f\u30d7\u30ed\u30bb\u30b9\u306f\u30cd\u30a4\u30c6\u30a3\u30d6\u30bf\u30a4\u30c8\u30eb\u30d0\u30fc\u3092\u7dad\u6301\u3057\u307e\u3059 (\u4f8b: obs64.exe)",
    titlebarExclusionsPlaceholder: "\u30d7\u30ed\u30bb\u30b9\u540d (\u4f8b: obs64.exe)",
    addBtn: "\u8ffd\u52a0",
    noExclusionsYet: "\u9664\u5916\u30a2\u30d7\u30ea\u306f\u307e\u3060\u3042\u308a\u307e\u305b\u3093",
    quickTools: "\u30af\u30a4\u30c3\u30af\u30c4\u30fc\u30eb",
    quickKana: "\u304b\u306a",
    quickNoteShort: "\u30e1\u30e2",
    quickMic: "\u30de\u30a4\u30af",
    quickMoodboard: "\u30e0\u30fc\u30c9",
    audioOutputFallback: "\u30aa\u30fc\u30c7\u30a3\u30aa\u51fa\u529b",
    sectionDock: "Dock",
    sectionMotionStartup: "\u30e2\u30fc\u30b7\u30e7\u30f3\u3068\u8d77\u52d5",
    sectionThemeGlass: "\u30c6\u30fc\u30de\u3068\u30ac\u30e9\u30b9",
    hideCustomTitlebarLabel: "\u30ab\u30b9\u30bf\u30e0\u30bf\u30a4\u30c8\u30eb\u30d0\u30fc\u3092\u96a0\u3059",
    hideCustomTitlebarDesc: "\u6700\u5927\u5316\u6642\u306bPWA / Electron\u306e\u30bf\u30a4\u30c8\u30eb\u30d0\u30fc\u3092\u30c8\u30c3\u30d7\u30d0\u30fc\u80cc\u9762\u306b\u7d71\u5408",
    customTitlebarOffsetLabel: "\u30bf\u30a4\u30c8\u30eb\u30d0\u30fc\u30aa\u30d5\u30bb\u30c3\u30c8",
    customTitlebarOffsetDesc: "\u30c8\u30c3\u30d7\u30d0\u30fc\u80cc\u9762\u306b\u96a0\u3059\u9ad8\u3055\uff08\u7d30\u3044\u7dda\u304c\u6b8b\u308b\u5834\u5408\u306b\u8abf\u6574\uff09",
    customTitlebarAppsLabel: "\u5bfe\u8c61\u30a2\u30d7\u30ea\u4e00\u89a7",
    customTitlebarAppsDesc: "\u7d71\u5408\u3059\u308b\u30a2\u30d7\u30ea\u540d\u307e\u305f\u306f\u30a6\u30a3\u30f3\u30c9\u30a6\u540d\uff08\u4f8b: gemini, spotify\uff09",
    customTitlebarAppsPlaceholder: "\u30a2\u30d7\u30ea\u540d\u307e\u305f\u306f\u30bf\u30a4\u30c8\u30eb\uff08\u4f8b: gemini\uff09",
    noCustomTitlebarApps: "\u8ffd\u52a0\u3055\u308c\u305f\u30a2\u30d7\u30ea\u306f\u3042\u308a\u307e\u305b\u3093",
    summaryAutoHide: "\u81ea\u52d5\u975e\u8868\u793a",
    summarySpotlight: "Spotlight",
    blurLabel: "\u307c\u304b\u3057\u5f37\u5ea6",
    topbarScaleLabel: "\u30c8\u30c3\u30d7\u30d0\u30fc\u6587\u5b57\u30b5\u30a4\u30ba",
    topbarScaleDesc: "\u30c7\u30a3\u30b9\u30d7\u30ec\u30a4\u306b\u5408\u308f\u305b\u3066\u6587\u5b57\u3068\u30a2\u30a4\u30b3\u30f3\u3092\u8abf\u6574",
    scaleCompact: "\u5c0f",
    scaleNormal: "\u6a19\u6e96",
    scaleLarge: "\u5927",
    clockSecondsLabel: "\u79d2\u3092\u8868\u793a",
    clockSecondsDesc: "\u30c8\u30c3\u30d7\u30d0\u30fc\u306e\u6642\u8a08\u306b\u79d2\u3092\u8868\u793a",
    showWeekdayLabel: "\u66dc\u65e5\u3092\u8868\u793a",
    showWeekdayDesc: "\u65e5\u4ed8\u306e\u6a2a\u306b\u66dc\u65e5\u3092\u8868\u793a",
    livePreviewLabel: "\u30e9\u30a4\u30d6\u30d7\u30ec\u30d3\u30e5\u30fc",
    resetTabBtn: "\u30bf\u30d6\u3092\u30ea\u30bb\u30c3\u30c8",
    diagnosticsLabel: "\u8a3a\u65ad\u60c5\u5831",
    diagnosticsDesc: (ver, res, dpr) => `Pavilion v${ver} · ${res} @ ${dpr}x DPI`,
    openKanaPopBtn: "Kana Pop \u3092\u958b\u304f",
    hideTaskbarLabel: "Windows \u30bf\u30b9\u30af\u30d0\u30fc\u3092\u96a0\u3059",
    hideTaskbarDesc: "オフにすると標準タスクバーを復元します",
    genieSpeedLabel: "ジニー速度",
    genieSpeedDesc: "最小化・復元アニメーションの速さ",
    speedFast: "速い",
    speedNormal: "標準",
    speedSmooth: "滑らか",
    dockDelayLabel: "Dock 表示遅延",
    dockDelayDesc: "画面下端にカーソルを当ててからの待ち時間",
    delayInstant: "即時",
    showNowPlayingLabel: "再生中バーを表示",
    showNowPlayingDesc: "トップバー中央にメディア操作を表示",
    backupLabel: "設定のバックアップ",
    backupFormat: "JSON 形式",
    backupSaved: "保存しました",
    backupLoaded: "読み込みました",
    backupInvalid: "無効なファイル",
    exportJson: "JSON 書き出し",
    importJson: "JSON 読み込み",
    restartLabel: "Pavilion Space を再起動",
    restartDesc: "解像度や DPI 変更後にシェルを再読み込み",
    restartBtn: "再起動",
    appMenusAria: "アプリメニュー",
    adjustVolume: "音量を調整",
    batteryLabel: (pct, charging) => (charging ? `バッテリー ${pct}%（充電中）` : `バッテリー ${pct}%`),
    windowsSettings: "Windows 設定",
    openRecycleBin: "ごみ箱を開く",
    launchAtStartup: "ログイン時に起動",
    fileExplorer: "エクスプローラー",
    terminalApp: "ターミナル",
    playing: "再生中",
    paused: "一時停止",
    loadingProcesses: "プロセスを読み込み中…",
    openTaskManager: "タスクマネージャーを開く...",
    cleanRamBtn: "RAM を解放",
    cleaningRam: "RAM を解放中...",
    ramFreed: "解放済み",
    wifiNotConnected: "Wi-Fi 未接続",
    networkSettings: "ネットワーク設定...",
    displayBrightnessAria: "画面の明るさ",
    lockShort: "ロック",
    trayTileHint: (label) => `${label}（左クリック: 開く・右クリック: オプション）`,
    trayHoverHint: "アイコンを右クリックで終了",
    winTrayTooltip: "Windows 標準のシステムトレイを開く（USB 取り出しなど）",
    prevMonth: "前の月",
    nextMonth: "次の月",
    backToToday: "今日に戻る",
    minutesShort: "分",
  },
  ko: {
    quitPavilionTitle: "Pavilion Space 종료",
    systemMonitorTitle: "시스템 모니터 (CPU, RAM 및 네트워크)",
    micMutedAria: "마이크 음소거됨",
    micActiveAria: "마이크 활성화됨",
    unmuteMic: "마이크 음소거 해제",
    muteMic: "마이크 음소거",
    focusTitle: "포커스 — 뽀모도로, 타이머 및 배경음",
    spotlightTitle: "Spotlight 검색",
    trayTitle: "시스템 트레이",
    controlCenterTitle: "제어 센터",
    settingsTitle: "Pavilion 설정",
    notificationsTitle: "알림 센터 (Win+N)",
    calendarTitle: "달력 열기",
    menuFile: "파일",
    menuEdit: "편집",
    menuView: "보기",
    menuApps: "앱",
    newExplorer: "파일 탐색기 열기",
    openTerminal: "터미널 열기",
    openNotes: "메모 열기",
    quitApp: "Pavilion Space 종료",
    clipboardHistory: "클립보드 기록 (Win+V)",
    taskManager: "작업 관리자",
    snapLeft: "왼쪽 분할",
    snapRight: "오른쪽 분할",
    snapCenter: "가운데 정렬",
    snapMaximize: "창 최대화",
    autoHideDock: "Dock 자동 숨기기",
    showDesktop: "바탕 화면 보기",
    nowPlaying: "재생 중",
    previousTrack: "이전 곡",
    playPause: "재생 / 일시정지",
    nextTrack: "다음 곡",
    systemMonitor: "시스템 모니터",
    cpuUsage: "CPU",
    ramUsage: "메모리",
    topMemoryApps: "메모리 상위 앱",
    sound: "사운드",
    muted: "음소거",
    mute: "음소거",
    unmute: "음소거 해제",
    display: "디스플레이",
    wifi: "Wi-Fi",
    connected: "연결됨",
    disconnected: "연결 끊김",
    bluetooth: "Bluetooth",
    openSettings: "설정",
    autoHide: "자동 숨김",
    startup: "시작 프로그램",
    enabled: "사용",
    on: "켬",
    off: "끔",
    lockScreen: "화면 잠금",
    weekdays: ["일", "월", "화", "수", "목", "금", "토"],
    spotlightPlaceholder: "앱 검색 또는 계산 (예: 25*4)...",
    spotlightCalcLabel: "계산기",
    spotlightNoMatch: "일치하는 앱이 없습니다",
    systemTray: "시스템 트레이",
    loading: "불러오는 중...",
    appsCount: (n) => `${n}개 앱`,
    trayScanning: "백그라운드 앱 검색 중...",
    trayEmpty: "활성 트레이 아이콘 없음",
    trayOpen: "열기",
    trayQuit: "종료",
    winTray: "Win 트레이",
    focus: "포커스",
    pomodoro: "뽀모도로",
    timer: "타이머",
    stopwatch: "스톱워치",
    phaseFocus: "집중",
    phaseShort: "휴식",
    phaseLong: "긴 휴식",
    sessionFocus: "집중 세션",
    sessionShort: "짧은 휴식",
    sessionLong: "긴 휴식",
    completedCount: (n) => `${n}회 완료`,
    start: "시작",
    pause: "일시정지",
    reset: "초기화",
    lap: "랩",
    ambientTitle: "집중 사운드",
    autoFocus: "집중 시 자동",
    soundOff: "끔",
    soundRain: "빗소리",
    soundWaves: "파도",
    soundFire: "모닥불",
    soundCafe: "카페",
    soundWhite: "화이트",
    volShort: "음량",
    dockRestore: "복원",
    dockMinimize: "최소화",
    dockClose: "닫기",
    dockOpenNew: "새 창 열기",
    dockMinimizedTag: "최소화됨",
    recycleBin: "휴지통",
  keepAwake: "화면 켜기 유지",
  dockWindows: "열린 창",
  quickNoteNew: "새 메모",
  spotCmdTag: "명령",
  spotCmdKeepAwake: "화면 켜기 유지 전환",
  spotCmdCleanRam: "시스템 RAM 정리",
  spotCmdMoodboard: "Moodboard 열기",
  spotCmdKana: "Kana Pop 열기",
  spotCmdSettings: "설정 열기",
  spotCmdTrash: "휴지통 열기",
    dockFollowCursor: "커서 모니터 따라가기",
    dockFollowCursorDesc: "커서가 있는 모니터로 Dock을 자동 이동",
    dockPin: "Dock에 고정",
    dockUnpin: "Dock 고정 해제",
    dockMinimized: "최소화됨",
    backupSection: "프로필 자동 백업",
    backupFolder: "백업 폴더",
    backupFolderPlaceholder: "기본값: Documents\\Pavilion Backups",
    backupAutoDaily: "매일 자동 백업",
    backupAutoDailyDesc: "설정, Dock 고정, 메모, Kana Pop SRS 및 Moodboard를 24시간마다 저장",
    backupNow: "지금 백업",
    backupRunning: "백업 중...",
    backupFolderSaved: "백업 완료",
    backupNever: "없음",
    backupLastAt: "마지막 백업",
    startMenuTitle: "시작 메뉴",
  winKeyHookLabel: "Windows 키로 Pavilion 시작 메뉴",
  winKeyHookHint: "단일 입력은 Pavilion, Win+D/E/R은 기존대로 작동",
    startMenuSearch: "앱, 설정, 문서 검색",
    startMenuPinned: "고정됨",
    startMenuRecent: "최근",
    startMenuAllApps: "모든 앱",
    startMenuShowAll: "모두 보기",
    startMenuShowLess: "간단히 보기",
    startMenuPin: "시작 메뉴에 고정",
    startMenuUnpin: "고정 해제",
    startMenuHome: "홈",
    startMenuDocuments: "문서",
    startMenuPictures: "사진",
    startMenuDownloads: "다운로드",
    startMenuOpenFolder: "탐색기에서 열기",
    startMenuNoRecent: "최근 항목이 없습니다",
    startMenuNoMatches: "일치하는 앱이나 문서가 없습니다",
    startMenuRecentlyAdded: "최근 추가됨",
    startMenuPowerLock: "잠금",
    startMenuPowerSleep: "절전",
    startMenuPowerRestart: "다시 시작",
    startMenuPowerShutdown: "시스템 종료",
    startMenuPowerQuit: "Pavilion 종료",
    settingsHeading: "Pavilion 설정",
    tabGeneral: "일반",
    tabAppearance: "화면",
    tabSystem: "시스템",
    tabDock: "Dock",
    dockSubtitle: "Dock \ud45c\uc2dc \ubc29\uc2dd, \uc544\uc774\ucf58 \ud06c\uae30, \ud655\ub300 \ubc0f \uae30\ubcf8 \uc571",
    dockLivePreviewTitle: "LIVE DOCK PREVIEW",
    dockTriggerTitle: "Dock \ud45c\uc2dc \ubaa8\ub4dc",
    dockTriggerHover: "\uac00\uc7a5\uc790\ub9ac \ud638\ubc84",
    dockTriggerHoverDesc: "\ud654\uba74 \ud558\ub2e8\uc73c\ub85c \ucee4\uc11c \uc774\ub3d9",
    dockTriggerDodge: "\uc2a4\ub9c8\ud2b8 \ud68c\ud53c",
    dockTriggerDodgeDesc: "\ucc3d\uc774 \uacb9\uce60 \ub54c\ub9cc \uc228\uae30\uae30",
    dockTriggerAlways: "\ud56d\uc0c1 \ud45c\uc2dc",
    dockTriggerAlwaysDesc: "\uc804\uccb4 \ud654\uba74 \uc81c\uc678 \ud56d\uc0c1 \uc720\uc9c0",
    dockHideDelayLabel: "Dock \uc228\uae40 \uc9c0\uc5f0",
    dockHideDelayDesc: "\ucee4\uc11c\uac00 \ubc97\uc5b4\ub09c \ud6c4 \uc228\uaca8\uc9c0\uae30\uae4c\uc9c0 \ub300\uae30 \uc2dc\uac04",
    dockIconSizingTitle: "\uc544\uc774\ucf58 \ud06c\uae30 \ubc0f \ud655\ub300",
    dockIconPxLabel: "Dock \uc544\uc774\ucf58 \ud06c\uae30",
    dockMaxZoomPxLabel: "\ucd5c\ub300 \ud655\ub300 \ud06c\uae30",
    dockDefaultAppsTitle: "DOCK \uae30\ubcf8 \uc571",
    dockDefaultBrowser: "\uae30\ubcf8 \ube0c\ub77c\uc6b0\uc800",
    dockDefaultBrowserDesc: "Windows \uae30\ubcf8 \ube0c\ub77c\uc6b0\uc800 \ub610\ub294 \uc9c1\uc811 \uc120\ud0dd",
    dockDefaultFiles: "\uae30\ubcf8 \ud30c\uc77c \uad00\ub9ac\uc790",
    dockDefaultFilesDesc: "\ud30c\uc77c \ud0d0\uc0c9\uae30 \ub610\ub294 \uc0ac\uc6a9\uc790 \uc9c0\uc815 \uc571",
    dockDefaultTerminal: "\uae30\ubcf8 \ud130\ubbf8\ub110",
    dockDefaultTerminalDesc: "Dock \ud130\ubbf8\ub110 \ube60\ub978 \uc2e4\ud589\uc5d0 \uc0ac\uc6a9",
    dockDefaultMusic: "\uae30\ubcf8 \uc74c\uc545 \ud50c\ub808\uc774\uc5b4",
    dockDefaultMusicDesc: "\uc124\uce58\ub41c \uc74c\uc545 \uc571 \uc120\ud0dd",
    dockDefaultEditor: "\uba54\ubaa8 / \ucf54\ub4dc \ud3b8\uc9d1\uae30",
    dockDefaultEditorDesc: "\uc120\ud638\ud558\ub294 \uba54\ubaa8 \ub610\ub294 \ucf54\ub4dc \ud3b8\uc9d1\uae30 \uc120\ud0dd",
    dockDefaultAuto: "\uc790\ub3d9 (\uc2dc\uc2a4\ud15c)",
    dockDefaultManual: "\ubbf8\uc124\uc815 (\uc218\ub3d9)",
    displayRefreshLabel: "\uc8fc\uc0ac\uc728",
    animationFpsLabel: "\uc560\ub2c8\uba54\uc774\uc158 FPS",
    animationFpsDesc: "\ubaa8\ub2c8\ud130 \uc8fc\uc0ac\uc728\uc5d0 \uc790\ub3d9\uc73c\ub85c \ub9de\ucd94\uac70\ub098 \ubaa9\ud45c FPS\ub97c \uc120\ud0dd\ud569\ub2c8\ub2e4",
    animationFpsAuto: "\uc790\ub3d9 (\ubaa8\ub2c8\ud130 Hz)",
    displayIdentifyBtn: "\uc2dd\ubcc4",
    displayClickHint: "\uc704 \ubaa8\ub2c8\ud130\ub97c \ud074\ub9ad\ud574 \uc8fc\uc0ac\uc728\uacfc \ud654\uba74 \ubc29\ud5a5\uc744 \uc870\uc808\ud558\uc138\uc694",
    displayOrientationLabel: "\ud654\uba74 \ubc29\ud5a5",
    displayOrientLandscape: "\uac00\ub85c",
    displayOrientPortrait: "\uc138\ub85c",
    displayOrientLandscapeFlip: "\uac00\ub85c (\ubc18\uc804)",
    displayOrientPortraitFlip: "\uc138\ub85c (\ubc18\uc804)",
    displayBrightnessLabel: "\ud654\uba74 \ubc1d\uae30",
    displayNightLightBtn: "\uc57c\uac04 \ubaa8\ub4dc",
    displayHdrBtn: "HDR \ubc0f \uc0c9\uc0c1",
    tabDisplay: "디스플레이",
    displaySubtitle: "감지된 모니터, 해상도, DPI 배율 및 배치",
    displayRefreshBtn: "새로고침",
    displayPrimaryBadge: "주 모니터",
    displaySecondaryBadge: "보조",
    displayResolutionLabel: "해상도",
    displayLogicalLabel: "논리",
    displayScaleLabel: "배율",
    displayPositionLabel: "위치",
    displayNoneFound: "감지된 모니터가 없습니다.",
    displayOpenWinSettings: "Windows 디스플레이 설정",
    resetDefault: "기본값 복원",
    quitPavilionBtn: "Pavilion 종료",
    languageLabel: "언어",
    languageDesc: "Pavilion Space 전체 표시 언어",
    autoHideDockDesc: "사용하지 않을 때 Dock을 자동으로 숨깁니다",
    dockMagLabel: "Dock 확대 효과",
    dockMagDesc: "마우스를 올리면 아이콘이 부드럽게 커집니다",
    dockSizeLabel: "Dock 아이콘 크기",
    dockSizeDesc: "작게, 보통, 크게 중 선택하세요",
    genieLabel: "지니 애니메이션",
    genieDesc: "60 FPS macOS 스타일 최소화 및 복원 효과",
    autostartLabel: "로그인 시 자동 실행",
    autostartDesc: "Windows 시작 시 Pavilion Space를 자동 실행",
    themeLabel: "테마",
    themeDesc: "상단 바, Dock 및 패널 색상 스타일",
    themeDark: "다크",
    themeGlass: "글래스",
    themeLight: "라이트",
    accentLabel: "강조 색상",
    accentDesc: "스위치, 슬라이더 및 활성 표시 색상",
    opacityLabel: "투명도",
    dockStyleLabel: "Dock 모서리 스타일",
    dockStyleDesc: "하단 Dock의 모서리 둥글기",
    styleRound: "둥글게",
    stylePill: "캡슐",
    styleSharp: "각지게",
    clock24hLabel: "24시간 형식",
    clock24hDesc: "상단 바 시계를 00:00–23:59 형식으로 표시",
    showDateLabel: "날짜 표시",
    showDateDesc: "시계 옆에 날짜를 표시합니다",
    netSpeedLabel: "네트워크 속도 표시",
    netSpeedDesc: "실시간 업로드/다운로드 속도 표시",
    reduceMotionLabel: "동작 줄이기 (절전)",
    reduceMotionDesc: "블러 및 전환 효과를 꺼서 GPU/배터리 절약",
  appMixer: "? ?? ??",
  noAudioApps: "?? ?? ?? ????",
  workspaceMode: "?????? ??",
  modeDefault: "??",
  modeWork: "??",
  modeGaming: "??",
  modeStudy: "??",
  modeDefaultDesc: "?? ?? ? ???? ?",
  modeWorkDesc: "?? ??? ?? ? Kana Pop ????",
  modeGamingDesc: "??/Genie ? ? RAM ?? ? Kana Pop ????",
  modeStudyDesc: "Kana Pop ?? ? ??? ???",
  minimizeWin: "???",
  maximizeWin: "???",
  restoreWin: "??",
  closeWin: "??",
  mergeTitlebarLabel: "??? ? ?? ??? ??",
  mergeTitlebarDesc: "?? ? ??? ? ?? ?? ???? ??? ?? ?? ??",
  autohideTopbarTabbedLabel: "? ? ??? ? ?? ? ?? ??",
  autohideTopbarTabbedDesc: "Chrome?????VS Code ??? ? ?? ?? ??? ?? ?? ? ??",
  storageLabel: "?? ??",
  batteryRemaining: "??? ??",
  matchWindowsAccent: "Windows ?? ???",
  updatesLabel: "????? ????",
  updatesDesc: "GitHub?? Pavilion Space ?? ??? ??",
  checkUpdatesBtn: "GitHub \ud655\uc778",
    tabShortcuts: "\ub2e8\ucd95\ud0a4",
    searchSettingsPlaceholder: "\uc124\uc815 \uac80\uc0c9...",
    searchNoResults: "\uc77c\uce58\ud558\ub294 \uc124\uc815\uc774 \uc5c6\uc2b5\ub2c8\ub2e4",
    spotlightHotkeyLabel: "Spotlight \ub2e8\ucd95\ud0a4",
    spotlightHotkeyDesc: "\uc5b4\ub290 \uc571\uc5d0\uc11c\ub098 Spotlight\ub97c \uc5ec\ub294 \uc804\uc5ed \ud0a4\ubcf4\ub4dc \ub2e8\ucd95\ud0a4",
    hotkeyOff: "\ub044\uae30",
    shortcutsRefTitle: "\ube60\ub978 \ucc38\uc870",
    shortcutOpenSpotlight: "Spotlight \uc5f4\uae30 / \ub2eb\uae30",
    shortcutQuickMath: "Spotlight \ub0b4 \ube60\ub978 \uacc4\uc0b0\uae30 (\uc608: 24*18)",
    shortcutClosePopover: "\uc5f4\ub9b0 \uc0c1\ub2e8 \ubc14 \ud31d\uc624\ubc84 \ub2eb\uae30",
    shortcutWindowControls: "\uc0c1\ub2e8 \ubc14\uc5d0\uc11c \ud65c\uc131 \ucc3d \ucd5c\uc18c\ud654, \ucd5c\ub300\ud654 \ub610\ub294 \ub2eb\uae30",
    topBarWidgetsTitle: "\uc0c1\ub2e8 \ubc14 \uc704\uc82f",
    showFocusPillLabel: "\uc9d1\uc911 \ud0c0\uc774\uba38",
    showFocusPillDesc: "\ubf40\ubaa8\ub3c4\ub85c, \ud0c0\uc774\uba38, \uc2a4\ud1b1\uc6cc\uce58 \ubc0f \ubc30\uacbd\uc74c \ubc84\ud2bc \ud45c\uc2dc",
    showKanaPopLabel: "Kana Pop (\u3042)",
    showKanaPopDesc: "\uc77c\ubcf8\uc5b4 \ud559\uc2b5 \ubbf8\ub2c8\uac8c\uc784 \ubc84\ud2bc \ud45c\uc2dc",
    showWorkspacePillLabel: "\uc6cc\ud06c\uc2a4\ud398\uc774\uc2a4 \ubaa8\ub4dc \ubc30\uc9c0",
    showWorkspacePillDesc: "\uc5c5\ubb34 / \uac8c\uc784 / \ud559\uc2b5 \ubaa8\ub4dc \ubc30\uc9c0 \ud45c\uc2dc",
    showWindowControlsLabel: "\ud65c\uc131 \ucc3d \ucee8\ud2b8\ub864 (\u2014 \u25a1 \u00d7)",
    showWindowControlsDesc: "Windows \uae30\ubcf8 \ucd5c\uc18c\ud654, \ucd5c\ub300\ud654, \ub2eb\uae30 \ubc84\ud2bc \ud45c\uc2dc",
    showQuickNoteLabel: "\ube60\ub978 \uba54\ubaa8",
    showQuickNoteDesc: "\uc0c1\ub2e8 \ubc14\uc5d0 \uac00\ubcbc\uc6b4 \uba54\ubaa8 \ud31d\uc624\ubc84 \ud45c\uc2dc",
    quickNoteTitle: "\ube60\ub978 \uba54\ubaa8",
    quickNotePlaceholder: "\uac04\ub2e8\ud55c \uba54\ubaa8 \uc785\ub825... (\uc790\ub3d9 \uc800\uc7a5)",
    quickNoteCopy: "\ubcf5\uc0ac",
    quickNoteCopied: "\ubcf5\uc0ac\ub428",
    quickNoteClear: "\uc9c0\uc6b0\uae30",
    spotlightClipTitle: "\ud074\ub9bd\ubcf4\ub4dc",
    spotlightClipOpen: "\uae30\ub85d \uc5f4\uae30 (Win+V)",
    spotlightClipRead: "\ud604\uc7ac \ud14d\uc2a4\ud2b8 \ubbf8\ub9ac\ubcf4\uae30",
    spotlightClipEmpty: "\ud074\ub9bd\ubcf4\ub4dc\uac00 \ube44\uc5b4 \uc788\uc2b5\ub2c8\ub2e4",
    spotlightClipBlocked: "\ud074\ub9bd\ubcf4\ub4dc \uc77d\uae30 \uad8c\ud55c\uc774 \ucc28\ub2e8\ub418\uc5c8\uc2b5\ub2c8\ub2e4",
    showActiveAppLabel: "\ud65c\uc131 \uc571 \uc774\ub984",
    showActiveAppDesc: "\uc67c\ucabd\uc5d0 \ud604\uc7ac \ud65c\uc131\ud654\ub41c \uc571 \uc81c\ubaa9 \ud45c\uc2dc",
    themePresetsLabel: "\ube60\ub978 \ud14c\ub9c8 \ud504\ub9ac\uc14b",
    themePresetsDesc: "\ud55c \ubc88\uc758 \ud074\ub9ad\uc73c\ub85c \ud14c\ub9c8, \uac15\uc870 \uc0c9\uc0c1, \ud22c\uba85\ub3c4\ub97c \ud568\uaed8 \uc801\uc6a9",
    customColorLabel: "\uc0ac\uc6a9\uc790 \uc9c0\uc815",
    trimRamLabel: "\uba54\ubaa8\ub9ac \ucd5c\uc801\ud654",
    trimRamDesc: "\uc0ac\uc6a9\ud558\uc9c0 \uc54a\ub294 \uc6cc\ud0b9\uc14b \uba54\ubaa8\ub9ac\ub97c \uc989\uc2dc \ud574\uc81c\ud569\ub2c8\ub2e4",
    trimRamBtn: "RAM \uc815\ub9ac",
    trimRamDone: "\uc644\ub8cc!",
    titlebarExclusionsLabel: "\uc81c\ubaa9 \ud45c\uc2dc\uc904 \ubcd1\ud569 \uc81c\uc678 \uc571",
    titlebarExclusionsDesc: "\uc9c0\uc815\ud55c \ud504\ub85c\uc138\uc2a4\ub294 \uae30\ubcf8 \uc81c\ubaa9 \ud45c\uc2dc\uc904\uc744 \uc720\uc9c0\ud569\ub2c8\ub2e4 (\uc608: obs64.exe)",
    titlebarExclusionsPlaceholder: "\ud504\ub85c\uc138\uc2a4 \uc774\ub984 (\uc608: obs64.exe)",
    addBtn: "\ucd94\uac00",
    noExclusionsYet: "\uc81c\uc678\ub41c \uc571\uc774 \uc5c6\uc2b5\ub2c8\ub2e4",
    quickTools: "\ube60\ub978 \ub3c4\uad6c",
    quickKana: "\uac00\ub098",
    quickNoteShort: "\uba54\ubaa8",
    quickMic: "\ub9c8\uc774\ud06c",
    quickMoodboard: "\ubb34\ub4dc\ubcf4\ub4dc",
    audioOutputFallback: "\uc624\ub514\uc624 \ucd9c\ub825",
    sectionDock: "Dock",
    sectionMotionStartup: "\ubaa8\uc158 \ubc0f \uc2dc\uc791",
    sectionThemeGlass: "\ud14c\ub9c8 \ubc0f \uae00\ub798\uc2a4",
    hideCustomTitlebarLabel: "\uc0ac\uc6a9\uc790 \uc9c0\uc815 \uc81c\ubaa9 \ud45c\uc2dc\uc904 \uc228\uae30\uae30",
    hideCustomTitlebarDesc: "\ucd5c\ub300\ud654 \uc2dc PWA / Electron \uc81c\ubaa9 \ud45c\uc2dc\uc904\uc744 \uc0c1\ub2e8 \ubc14 \ub4a4\ub85c \ud1b5\ud569",
    customTitlebarOffsetLabel: "\uc81c\ubaa9 \ud45c\uc2dc\uc904 \uc624\ud504\uc14b",
    customTitlebarOffsetDesc: "\uc0c1\ub2e8 \ubc14 \ub4a4\ub85c \uc228\uae38 \ub192\uc774(\uc587\uc740 \uc120\uc774 \ub0a8\uc73c\uba74 \uc870\uc808)",
    customTitlebarAppsLabel: "\ub300\uc0c1 \uc571 \ubaa9\ub85d",
    customTitlebarAppsDesc: "\uc0c1\ub2e8 \ubc14\uc5d0 \ud1b5\ud569\ud560 \uc571 \ub610\ub294 \ucc3d \uc81c\ubaa9(\uc608: gemini, spotify)",
    customTitlebarAppsPlaceholder: "\uc571 \uc774\ub984 \ub610\ub294 \ucc3d \uc81c\ubaa9(\uc608: gemini)",
    noCustomTitlebarApps: "\ucd94\uac00\ub41c \uc571\uc774 \uc5c6\uc2b5\ub2c8\ub2e4",
    summaryAutoHide: "\uc790\ub3d9 \uc228\uae40",
    summarySpotlight: "Spotlight",
    blurLabel: "\ube14\ub7ec \uac15\ub3c4",
    topbarScaleLabel: "\uc0c1\ub2e8 \ubc14 \ud14d\uc2a4\ud2b8 \ud06c\uae30",
    topbarScaleDesc: "\ub514\uc2a4\ud50c\ub808\uc774\uc5d0 \ub9de\uac8c \uae00\uaf34\uacfc \uc544\uc774\ucf58 \ud06c\uae30 \uc870\uc815",
    scaleCompact: "\uc791\uac8c",
    scaleNormal: "\ubcf4\ud1b5",
    scaleLarge: "\ud06c\uac8c",
    clockSecondsLabel: "\ucd08 \ud45c\uc2dc",
    clockSecondsDesc: "\uc0c1\ub2e8 \ubc14 \uc2dc\uacc4\uc5d0 \ucd08 \ud45c\uc2dc",
    showWeekdayLabel: "\uc694\uc77c \ud45c\uc2dc",
    showWeekdayDesc: "\ub0a0\uc9dc \uc606\uc5d0 \uc694\uc77c \ud45c\uc2dc",
    livePreviewLabel: "\uc2e4\uc2dc\uac04 \ubbf8\ub9ac\ubcf4\uae30",
    resetTabBtn: "\ud0ed \ucd08\uae30\ud654",
    diagnosticsLabel: "\uc9c4\ub2e8 \uc815\ubcf4",
    diagnosticsDesc: (ver, res, dpr) => `Pavilion v${ver} · ${res} @ ${dpr}x DPI`,
    openKanaPopBtn: "Kana Pop \uc5f4\uae30",
    hideTaskbarLabel: "Windows \uc791\uc5c5 \ud45c\uc2dc\uc904 \uc228\uae30\uae30",
    hideTaskbarDesc: "끄면 기본 작업 표시줄이 즉시 복원됩니다",
    genieSpeedLabel: "지니 속도",
    genieSpeedDesc: "최소화 및 복원 애니메이션 속도",
    speedFast: "빠르게",
    speedNormal: "보통",
    speedSmooth: "부드럽게",
    dockDelayLabel: "Dock 표시 지연",
    dockDelayDesc: "화면 하단에 커서를 댈 때 대기 시간",
    delayInstant: "즉시",
    showNowPlayingLabel: "상단 바 재생 정보",
    showNowPlayingDesc: "상단 바 중앙에 미디어 컨트롤 표시",
    backupLabel: "설정 백업",
    backupFormat: "JSON 형식",
    backupSaved: "저장됨",
    backupLoaded: "불러옴",
    backupInvalid: "잘못된 파일",
    exportJson: "JSON 내보내기",
    importJson: "JSON 가져오기",
    restartLabel: "Pavilion Space 재시작",
    restartDesc: "해상도/DPI 변경 후 셸 다시 불러오기",
    restartBtn: "재시작",
    appMenusAria: "앱 메뉴",
    adjustVolume: "볼륨 조절",
    batteryLabel: (pct, charging) => (charging ? `배터리 ${pct}% (충전 중)` : `배터리 ${pct}%`),
    windowsSettings: "Windows 설정",
    openRecycleBin: "휴지통 열기",
    launchAtStartup: "로그인 시 시작",
    fileExplorer: "파일 탐색기",
    terminalApp: "터미널",
    playing: "재생 중",
    paused: "일시정지",
    loadingProcesses: "프로세스 불러오는 중…",
    openTaskManager: "작업 관리자 열기...",
    cleanRamBtn: "RAM 정리",
    cleaningRam: "RAM 정리 중...",
    ramFreed: "확보됨",
    wifiNotConnected: "Wi-Fi에 연결되지 않음",
    networkSettings: "네트워크 설정...",
    displayBrightnessAria: "화면 밝기",
    lockShort: "잠금",
    trayTileHint: (label) => `${label} (좌클릭: 열기 • 우클릭: 옵션)`,
    trayHoverHint: "아이콘을 우클릭해 종료",
    winTrayTooltip: "Windows 기본 시스템 트레이 열기 (USB 제거 등)",
    prevMonth: "이전 달",
    nextMonth: "다음 달",
    backToToday: "오늘로 돌아가기",
    minutesShort: "분",
  },
};

export function getTranslations(lang: PavilionLang): Translations {
  return TRANSLATIONS[lang] ?? TRANSLATIONS.en;
}