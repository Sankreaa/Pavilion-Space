import type { PavilionLang } from "./translations";

export interface MoodboardStrings {
  titlePrefix: string;
  defaultProject: string;
  newBoard: string;
  deleteBoard: string;
  exportJson: string;
  exportPng: string;
  toolSwatch: string;
  swatchCopied: string;
  swatchAddColor: string;
  ytPlayInline: string;
  ytClosePlayer: string;
  saveAsTemplate: string;
  templateSaved: string;
  myTemplates: string;
  deleteTemplate: string;
  importJson: string;
  exported: string;
  saved: string;
  saving: string;
  toolSelect: string;
  toolSticky: string;
  toolText: string;
  toolImage: string;
  toolLink: string;
  toolKanban: string;
  toolRect: string;
  toolCircle: string;
  toolFrame: string;
  toolArrow: string;
  toolPen: string;
  toolSnap: string;
  toolArrangeGrid: string;
  toolResetView: string;
  fitToScreen: string;
  toggleFullscreen: string;
  undo: string;
  redo: string;
  duplicate: string;
  bringFront: string;
  sendBack: string;
  remove: string;
  openLink: string;
  addLinkPlaceholder: string;
  addLinkBtn: string;
  arrowHint: string;
  penHint: string;
  emptyHint: string;
  newStickyText: string;
  newTextPlaceholder: string;
  frameTitle: string;
  loadingPreview: string;
  // Phase 1-4: Sidebar, Home Hub, Spaces, Kanban
  home: string;
  starred: string;
  spaces: string;
  newSpace: string;
  defaultSpace: string;
  searchPlaceholder: string;
  startSomethingNew: string;
  tplBlank: string;
  tplKanban: string;
  tplFlowchart: string;
  tplPersonas: string;
  jumpBackRecents: string;
  colName: string;
  colSpace: string;
  colUpdated: string;
  spaceOverview: string;
  spaceDescPlaceholder: string;
  boardsInSpace: string;
  noBoardsMatch: string;
  addCard: string;
  addColumn: string;
  cardTitlePlaceholder: string;
  kanbanBacklog: string;
  kanbanInProgress: string;
  kanbanDone: string;
  toggleSidebar: string;
  starBoard: string;
  justNow: string;
  lockItem: string;
  unlockItem: string;
  toggleMinimap: string;
  bold: string;
}

export const MOODBOARD_STRINGS: Record<PavilionLang, MoodboardStrings> = {
  en: {
    titlePrefix: "Moodboard",
    defaultProject: "Untitled board",
    newBoard: "New board",
    deleteBoard: "Delete board",
    exportJson: "Export JSON",
    exportPng: "Export PNG",
    toolSwatch: "Color Swatch",
    swatchCopied: "Copied!",
    swatchAddColor: "Add color",
    ytPlayInline: "Play inline",
    ytClosePlayer: "Close video",
    saveAsTemplate: "Save Template",
    templateSaved: "Template saved!",
    myTemplates: "My Templates",
    deleteTemplate: "Delete template",
    importJson: "Import JSON",
    exported: "Exported",
    saved: "Saved",
    saving: "Saving...",
    toolSelect: "Select / Pan",
    toolSticky: "Add sticky note",
    toolText: "Add text",
    toolImage: "Add image",
    toolLink: "Add link card (YouTube / Web)",
    toolKanban: "Add Kanban board",
    toolRect: "Add rectangle",
    toolCircle: "Add circle",
    toolFrame: "Add frame",
    toolArrow: "Connect two items",
    toolPen: "Freehand draw",
    toolSnap: "Snap to grid",
    toolArrangeGrid: "Auto-align stickies to grid",
    toolResetView: "Reset view",
    fitToScreen: "Fit to screen",
    toggleFullscreen: "Toggle fullscreen",
    undo: "Undo (Ctrl+Z)",
    redo: "Redo (Ctrl+Y)",
    duplicate: "Duplicate (Ctrl+D)",
    bringFront: "Bring to front",
    sendBack: "Send to back",
    remove: "Remove",
    openLink: "Open link",
    addLinkPlaceholder: "Paste YouTube or web URL...",
    addLinkBtn: "Add",
    arrowHint: "Click source item, then target item",
    penHint: "Drag on canvas to draw",
    emptyHint: "Drop images, paste a link (Ctrl+V), or pick a tool on the left",
    newStickyText: "New note...",
    newTextPlaceholder: "Type text here...",
    frameTitle: "Group frame",
    loadingPreview: "Loading preview...",
    home: "Home",
    starred: "Starred",
    spaces: "Spaces",
    newSpace: "New space",
    defaultSpace: "Personal",
    searchPlaceholder: "Search boards or notes...",
    startSomethingNew: "Start something new",
    tplBlank: "Blank board",
    tplKanban: "Kanban Board",
    tplFlowchart: "Flowchart",
    tplPersonas: "Sticky Grid",
    jumpBackRecents: "Jump back to recents",
    colName: "Name",
    colSpace: "Space",
    colUpdated: "Modified",
    spaceOverview: "Space Overview",
    spaceDescPlaceholder: "Add a short description or goal for this space...",
    boardsInSpace: "Boards in this space",
    noBoardsMatch: "No matching boards found.",
    addCard: "+ Add card",
    addColumn: "+ Column",
    cardTitlePlaceholder: "Card title...",
    kanbanBacklog: "Backlog",
    kanbanInProgress: "In progress",
    kanbanDone: "Done",
    toggleSidebar: "Toggle sidebar",
    starBoard: "Pin / Star board",
    justNow: "Just now",
    lockItem: "Lock item",
    unlockItem: "Unlock item",
    toggleMinimap: "Toggle minimap",
    bold: "Bold",
  },
  id: {
    titlePrefix: "Moodboard",
    defaultProject: "Board tanpa judul",
    newBoard: "Board baru",
    deleteBoard: "Hapus board",
    exportJson: "Ekspor JSON",
    exportPng: "Ekspor PNG",
    toolSwatch: "Palet Warna",
    swatchCopied: "Disalin!",
    swatchAddColor: "Tambah warna",
    ytPlayInline: "Putar di sini",
    ytClosePlayer: "Tutup video",
    saveAsTemplate: "Simpan Template",
    templateSaved: "Template tersimpan!",
    myTemplates: "Template Saya",
    deleteTemplate: "Hapus template",
    importJson: "Impor JSON",
    exported: "Diekspor",
    saved: "Tersimpan",
    saving: "Menyimpan...",
    toolSelect: "Pilih / Geser",
    toolSticky: "Tambah sticky note",
    toolText: "Tambah teks",
    toolImage: "Tambah gambar",
    toolLink: "Tambah kartu link (YouTube / Web)",
    toolKanban: "Tambah papan Kanban",
    toolRect: "Tambah kotak",
    toolCircle: "Tambah lingkaran",
    toolFrame: "Tambah frame",
    toolArrow: "Hubungkan dua item",
    toolPen: "Gambar bebas (Pen)",
    toolSnap: "Snap ke grid",
    toolArrangeGrid: "Rapikan sticky note ke grid",
    toolResetView: "Reset tampilan",
    fitToScreen: "Paskan ke layar",
    toggleFullscreen: "Layar penuh",
    undo: "Undo (Ctrl+Z)",
    redo: "Redo (Ctrl+Y)",
    duplicate: "Duplikat (Ctrl+D)",
    bringFront: "Pindah ke depan",
    sendBack: "Pindah ke belakang",
    remove: "Hapus",
    openLink: "Buka link",
    addLinkPlaceholder: "Tempel link YouTube atau web...",
    addLinkBtn: "Tambah",
    arrowHint: "Klik item awal, lalu item tujuan",
    penHint: "Seret di kanvas untuk menggambar",
    emptyHint: "Seret gambar, tempel link (Ctrl+V), atau pilih alat di kiri",
    newStickyText: "Catatan baru...",
    newTextPlaceholder: "Tulis teks di sini...",
    frameTitle: "Area grup",
    loadingPreview: "Memuat preview...",
    home: "Beranda",
    starred: "Penting",
    spaces: "Spaces",
    newSpace: "Space baru",
    defaultSpace: "Pribadi",
    searchPlaceholder: "Cari board atau catatan...",
    startSomethingNew: "Mulai sesuatu yang baru",
    tplBlank: "Board kosong",
    tplKanban: "Papan Kanban",
    tplFlowchart: "Flowchart",
    tplPersonas: "Grid Sticky",
    jumpBackRecents: "Terakhir dibuka",
    colName: "Nama",
    colSpace: "Space",
    colUpdated: "Diubah",
    spaceOverview: "Ringkasan Space",
    spaceDescPlaceholder: "Tambahkan deskripsi atau tujuan singkat space ini...",
    boardsInSpace: "Board di space ini",
    noBoardsMatch: "Tidak ada board yang cocok.",
    addCard: "+ Tambah kartu",
    addColumn: "+ Kolom",
    cardTitlePlaceholder: "Judul kartu...",
    kanbanBacklog: "Backlog",
    kanbanInProgress: "Dikerjakan",
    kanbanDone: "Selesai",
    toggleSidebar: "Buka/tutup sidebar",
    starBoard: "Pin / Bintangi board",
    justNow: "Baru saja",
    lockItem: "Kunci item",
    unlockItem: "Buka kunci",
    toggleMinimap: "Tampilkan minimap",
    bold: "Tebal",
  },
  ja: {
    titlePrefix: "\u30e0\u30fc\u30c9\u30dc\u30fc\u30c9",
    defaultProject: "\u7121\u984c\u306e\u30dc\u30fc\u30c9",
    newBoard: "\u65b0\u898f\u30dc\u30fc\u30c9",
    deleteBoard: "\u30dc\u30fc\u30c9\u524a\u9664",
    exportJson: "JSON\u66f8\u304d\u51fa\u3057",
    exportPng: "PNG\u66f8\u304d\u51fa\u3057",
    toolSwatch: "カラースウォッチ",
    swatchCopied: "コピーしました!",
    swatchAddColor: "色を追加",
    ytPlayInline: "ここで再生",
    ytClosePlayer: "動画を閉じる",
    saveAsTemplate: "テンプレート保存",
    templateSaved: "保存しました!",
    myTemplates: "マイテンプレート",
    deleteTemplate: "テンプレート削除",
    importJson: "JSON\u8aad\u307f\u8fbc\u307f",
    exported: "\u66f8\u304d\u51fa\u3057\u6e08\u307f",
    saved: "\u4fdd\u5b58\u6e08\u307f",
    saving: "\u4fdd\u5b58\u4e2d...",
    toolSelect: "\u9078\u629e / \u79fb\u52d5",
    toolSticky: "\u4ed8\u7b8b\u3092\u8ffd\u52a0",
    toolText: "\u30c6\u30ad\u30b9\u30c8\u8ffd\u52a0",
    toolImage: "\u753b\u50cf\u8ffd\u52a0",
    toolLink: "\u30ea\u30f3\u30af\u30ab\u30fc\u30c9\u8ffd\u52a0",
    toolKanban: "\u30ab\u30f3\u30d0\u30f3\u3092\u8ffd\u52a0",
    toolRect: "\u56db\u89d2\u5f62\u8ffd\u52a0",
    toolCircle: "\u5186\u3092\u8ffd\u52a0",
    toolFrame: "\u30d5\u30ec\u30fc\u30e0\u8ffd\u52a0",
    toolArrow: "2\u3064\u3092\u7e4b\u3050",
    toolPen: "\u30d5\u30ea\u30fc\u30cf\u30f3\u30c9\u63cf\u753b",
    toolSnap: "\u30b0\u30ea\u30c3\u30c9\u306b\u5438\u7740",
    toolArrangeGrid: "\u4ed8\u7b8b\u3092\u30b0\u30ea\u30c3\u30c9\u6574\u5217",
    toolResetView: "\u8868\u793a\u30ea\u30bb\u30c3\u30c8",
    fitToScreen: "\u753b\u9762\u306b\u53ce\u3081\u308b",
    toggleFullscreen: "\u5168\u753b\u9762\u5207\u66ff",
    undo: "\u5143\u306b\u623b\u3059 (Ctrl+Z)",
    redo: "\u3084\u308a\u76f4\u3059 (Ctrl+Y)",
    duplicate: "\u8907\u88fd (Ctrl+D)",
    bringFront: "\u524d\u9762\u3078",
    sendBack: "\u80cc\u9762\u3078",
    remove: "\u524a\u9664",
    openLink: "\u30ea\u30f3\u30af\u3092\u958b\u304f",
    addLinkPlaceholder: "YouTube\u3084Web URL\u3092\u8cbc\u308a\u4ed8\u3051...",
    addLinkBtn: "\u8ffd\u52a0",
    arrowHint: "\u59cb\u70b9\u3068\u7d42\u70b9\u306e\u30a2\u30a4\u30c6\u30e0\u3092\u30af\u30ea\u30c3\u30af",
    penHint: "\u30ad\u30e3\u30f3\u30d0\u30b9\u4e0a\u3092\u30c9\u30e9\u30c3\u30b0\u3057\u3066\u63cf\u753b",
    emptyHint: "\u753b\u50cf\u3092\u30c9\u30ed\u30c3\u30d7\u3001URL\u3092Ctrl+V\u3001\u307e\u305f\u306f\u5de6\u306e\u30c4\u30fc\u30eb\u3092\u9078\u629e",
    newStickyText: "\u65b0\u3057\u3044\u30e1\u30e2...",
    newTextPlaceholder: "\u30c6\u30ad\u30b9\u30c8\u3092\u5165\u529b...",
    frameTitle: "\u30b0\u30eb\u30fc\u30d7\u67a0",
    loadingPreview: "\u8aad\u307f\u8fbc\u307f\u4e2d...",
    home: "\u30db\u30fc\u30e0",
    starred: "\u304a\u6c17\u306b\u5165\u308a",
    spaces: "\u30b9\u30da\u30fc\u30b9",
    newSpace: "\u65b0\u898f\u30b9\u30da\u30fc\u30b9",
    defaultSpace: "\u30d1\u30fc\u30bd\u30ca\u30eb",
    searchPlaceholder: "\u30dc\u30fc\u30c9\u3084\u30e1\u30e2\u3092\u691c\u7d22...",
    startSomethingNew: "\u65b0\u3057\u304f\u59cb\u3081\u308b",
    tplBlank: "\u7a7a\u306e\u30dc\u30fc\u30c9",
    tplKanban: "\u30ab\u30f3\u30d0\u30f3\u30dc\u30fc\u30c9",
    tplFlowchart: "\u30d5\u30ed\u30fc\u30c1\u30e3\u30fc\u30c8",
    tplPersonas: "\u4ed8\u7b8b\u30b0\u30ea\u30c3\u30c9",
    jumpBackRecents: "\u6700\u8fd1\u306e\u30dc\u30fc\u30c9",
    colName: "\u540d\u524d",
    colSpace: "\u30b9\u30da\u30fc\u30b9",
    colUpdated: "\u66f4\u65b0",
    spaceOverview: "\u30b9\u30da\u30fc\u30b9\u6982\u8981",
    spaceDescPlaceholder: "\u3053\u306e\u30b9\u30da\u30fc\u30b9\u306e\u8aac\u660e\u3084\u76ee\u7684\u3092\u8a18\u5165...",
    boardsInSpace: "\u3053\u306e\u30b9\u30da\u30fc\u30b9\u306e\u30dc\u30fc\u30c9",
    noBoardsMatch: "\u4e00\u81f4\u3059\u308b\u30dc\u30fc\u30c9\u304c\u3042\u308a\u307e\u305b\u3093\u3002",
    addCard: "+ \u30ab\u30fc\u30c9\u8ffd\u52a0",
    addColumn: "+ \u5217\u3092\u8ffd\u52a0",
    cardTitlePlaceholder: "\u30ab\u30fc\u30c9\u540d...",
    kanbanBacklog: "\u30d0\u30c3\u30af\u30ed\u30b0",
    kanbanInProgress: "\u9032\u884c\u4e2d",
    kanbanDone: "\u5b8c\u4e86",
    toggleSidebar: "\u30b5\u30a4\u30c9\u30d0\u30fc\u5207\u66ff",
    starBoard: "\u304a\u6c17\u306b\u5165\u308a",
    justNow: "\u305f\u3063\u305f\u4eca",
    lockItem: "\u30ed\u30c3\u30af",
    unlockItem: "\u30ed\u30c3\u30af\u89e3\u9664",
    toggleMinimap: "\u30df\u30cb\u30de\u30c3\u30d7",
    bold: "\u592a\u5b57",
  },
  ko: {
    titlePrefix: "\ubb34\ub4dc\ubcf4\ub4dc",
    defaultProject: "\uc81c\ubaa9 \uc5c6\ub294 \ubcf4\ub4dc",
    newBoard: "\uc0c8 \ubcf4\ub4dc",
    deleteBoard: "\ubcf4\ub4dc \uc0ad\uc81c",
    exportJson: "JSON \ub0b4\ubcf4\ub0b4\uae30",
    exportPng: "PNG \ub0b4\ubcf4\ub0b4\uae30",
    toolSwatch: "컬러 스워치",
    swatchCopied: "복사됨!",
    swatchAddColor: "색상 추가",
    ytPlayInline: "인라인 재생",
    ytClosePlayer: "동영상 닫기",
    saveAsTemplate: "템플릿 저장",
    templateSaved: "템플릿 저장됨!",
    myTemplates: "내 템플릿",
    deleteTemplate: "템플릿 삭제",
    importJson: "JSON \uac00\uc838\uc624\uae30",
    exported: "\ub0b4\ubcf4\ub0b4\uae30 \uc644\ub8cc",
    saved: "\uc800\uc7a5\ub428",
    saving: "\uc800\uc7a5 \uc911...",
    toolSelect: "\uc120\ud0dd / \uc774\ub3d9",
    toolSticky: "\uc2a4\ud2f0\ud0a4 \ub178\ud2b8 \ucd94\uac00",
    toolText: "\ud14d\uc2a4\ud2b8 \ucd94\uac00",
    toolImage: "\uc774\ubbf8\uc9c0 \ucd94\uac00",
    toolLink: "\ub9c1\ud06c \uce74\ub4dc \ucd94\uac00",
    toolKanban: "\uce78\ubc18 \ubcf4\ub4dc \ucd94\uac00",
    toolRect: "\uc0ac\uac01\ud615 \ucd94\uac00",
    toolCircle: "\uc6d0 \ucd94\uac00",
    toolFrame: "\ud504\ub808\uc784 \ucd94\uac00",
    toolArrow: "\ub450 \ud56d\ubaa9 \uc5f0\uacb0",
    toolPen: "\uc790\uc720 \uadf8\ub9ac\uae30",
    toolSnap: "\uadf8\ub9ac\ub4dc \uc2a4\ub0c5",
    toolArrangeGrid: "\uc2a4\ud2f0\ud0a4 \uc790\ub3d9 \uc815\ub82c",
    toolResetView: "\ubcf4\uae30 \ucd08\uae30\ud654",
    fitToScreen: "\ud654\uba74\uc5d0 \ub9de\ucd94\uae30",
    toggleFullscreen: "\uc804\uccb4 \ud654\uba74",
    undo: "\uc2e4\ud589 \ucde8\uc18c (Ctrl+Z)",
    redo: "\ub2e4\uc2dc \uc2e4\ud589 (Ctrl+Y)",
    duplicate: "\ubcf5\uc81c (Ctrl+D)",
    bringFront: "\ub9e8 \uc55e\uc73c\ub85c",
    sendBack: "\ub9e8 \ub4a4\ub85c",
    remove: "\uc0ad\uc81c",
    openLink: "\ub9c1\ud06c \uc5f4\uae30",
    addLinkPlaceholder: "YouTube \ub610\ub294 \uc6f9 URL \ubd99\uc5ec\ub123\uae30...",
    addLinkBtn: "\ucd94\uac00",
    arrowHint: "\uc2dc\uc791 \ud56d\ubaa9\uacfc \ub300\uc0c1 \ud56d\ubaa9\uc744 \ud074\ub9ad",
    penHint: "\uce94\ubc84\uc2a4\ub97c \ub4dc\ub798\uadf8\ud574\uc11c \uadf8\ub9ac\uae30",
    emptyHint: "\uc774\ubbf8\uc9c0 \ub4dc\ub86d, URL Ctrl+V, \ub610\ub294 \uc67c\ucabd \ub3c4\uad6c \uc120\ud0dd",
    newStickyText: "\uc0c8 \uba54\ubaa8...",
    newTextPlaceholder: "\ud14d\uc2a4\ud2b8 \uc785\ub825...",
    frameTitle: "\uadf8\ub8f9 \ud504\ub808\uc784",
    loadingPreview: "\ubbf8\ub9ac\ubcf4\uae30 \ubd88\ub7ec\uc624\ub294 \uc911...",
    home: "\ud648",
    starred: "\uc911\uc694",
    spaces: "\uc2a4\ud398\uc774\uc2a4",
    newSpace: "\uc0c8 \uc2a4\ud398\uc774\uc2a4",
    defaultSpace: "\uac1c\uc778",
    searchPlaceholder: "\ubcf4\ub4dc \ub610\ub294 \uba54\ubaa8 \uac80\uc0c9...",
    startSomethingNew: "\uc0c8\ub85c \uc2dc\uc791\ud558\uae30",
    tplBlank: "\ube48 \ubcf4\ub4dc",
    tplKanban: "\uce78\ubc18 \ubcf4\ub4dc",
    tplFlowchart: "\ud50c\ub85c\uc6b0\ucc28\ud2b8",
    tplPersonas: "\uc2a4\ud2f0\ud0a4 \uadf8\ub9ac\ub4dc",
    jumpBackRecents: "\ucd5c\uadfc \ud56d\ubaa9",
    colName: "\uc774\ub984",
    colSpace: "\uc2a4\ud398\uc774\uc2a4",
    colUpdated: "\uc218\uc815\uc77c",
    spaceOverview: "\uc2a4\ud398\uc774\uc2a4 \uac1c\uc694",
    spaceDescPlaceholder: "\uc774 \uc2a4\ud398\uc774\uc2a4\uc758 \uc124\uba85\uc774\ub098 \ubaa9\ud45c\ub97c \uc785\ub825\ud558\uc138\uc694...",
    boardsInSpace: "\uc774 \uc2a4\ud398\uc774\uc2a4\uc758 \ubcf4\ub4dc",
    noBoardsMatch: "\uc77c\uce58\ud558\ub294 \ubcf4\ub4dc\uac00 \uc5c6\uc2b5\ub2c8\ub2e4.",
    addCard: "+ \uce74\ub4dc \ucd94\uac00",
    addColumn: "+ \uc5f4 \ucd94\uac00",
    cardTitlePlaceholder: "\uce74\ub4dc \uc81c\ubaa9...",
    kanbanBacklog: "\ubc31\ub85c\uadf8",
    kanbanInProgress: "\uc9c4\ud589 \uc911",
    kanbanDone: "\uc644\ub8cc",
    toggleSidebar: "\uc0ac\uc774\ub4dc\ubc14 \ud1a0\uae00",
    starBoard: "\uc990\uaca8\ucc3e\uae30",
    justNow: "\ubc29\uae08 \uc804",
    lockItem: "\uc7a0\uae08",
    unlockItem: "\uc7a0\uae08 \ud574\uc81c",
    toggleMinimap: "\ubbf8\ub2c8\ub9f5",
    bold: "\uad75\uac8c",
  },
};
