import type { PavilionLang } from "./translations";

export interface JpUiStrings {
  appTitle: string;
  topBarTitle: string;
  tabLearn: string;
  tabChart: string;
  tabStats: string;
  enableQuiz: string;
  enableQuizDesc: string;
  intervalLabel: string;
  intervalDesc: string;
  stepLabel: string;
  stepDesc: string;
  step1: string;
  step2: string;
  step3: string;
  step4: string;
  modeLabel: string;
  modeDesc: string;
  modeType: string;
  modeChoice: string;
  modeMixed: string;
  pauseFullscreen: string;
  pauseFullscreenDesc: string;
  soundChime: string;
  soundChimeDesc: string;
  practiceNow: string;
  quizPromptKana: string;
  quizPromptKanji: string;
  typePlaceholder: string;
  checkBtn: string;
  hintBtn: string;
  skipBtn: string;
  nextBtn: string;
  correctLabel: string;
  wrongLabel: string;
  answerIs: string;
  streakLabel: string;
  bestStreakLabel: string;
  accuracyLabel: string;
  answeredLabel: string;
  masteredLabel: string;
  srsDueLabel: string;
  heatmapTitle: string;
  weakestTitle: string;
  weakestEmpty: string;
  resetProgress: string;
  resetDone: string;
  minUnit: string;
  includeDakuten: string;
  includeDakutenDesc: string;
  includeYoon: string;
  includeYoonDesc: string;
  dailyGoalLabel: string;
  dailyGoalDesc: string;
  todayProgress: string;
  goalReached: string;
  subtitle: string;
  dayStreakUnit: string;
  todayUnit: string;
  chartHiragana: string;
  chartKatakana: string;
  chartKanji: string;
}

const JP_I18N: Record<PavilionLang, JpUiStrings> = {
  en: {
    appTitle: "Kana Pop — Learn Japanese",
    topBarTitle: "Kana Pop — Japanese Minigame Settings",
    tabLearn: "Learn",
    tabChart: "Chart",
    tabStats: "Progress",
    enableQuiz: "Periodic Pop-up Quiz",
    enableQuizDesc: "Automatically show a mini Japanese quiz in the center of your screen",
    intervalLabel: "Pop-up Interval",
    intervalDesc: "How often the quiz panel appears",
    stepLabel: "Learning Step",
    stepDesc: "Progress from Hiragana to Katakana and Everyday Kanji",
    step1: "Step 1 · Hiragana",
    step2: "Step 2 · Katakana",
    step3: "Step 3 · Everyday Kanji",
    step4: "Step 4 · Mixed Review",
    modeLabel: "Answer Style",
    modeDesc: "Type romaji, pick 4 choices, or mix both",
    modeType: "Type",
    modeChoice: "Choice",
    modeMixed: "Mixed",
    pauseFullscreen: "Pause in Fullscreen",
    pauseFullscreenDesc: "Never interrupt games or fullscreen videos",
    soundChime: "Completion Chime",
    soundChimeDesc: "Play a gentle sound when you answer right",
    practiceNow: "Practice Now",
    quizPromptKana: "What is the romaji for this character?",
    quizPromptKanji: "What is the reading or meaning of this Kanji?",
    typePlaceholder: "Type romaji & press Enter...",
    checkBtn: "Check",
    hintBtn: "Hint",
    skipBtn: "Skip",
    nextBtn: "Next",
    correctLabel: "Correct!",
    wrongLabel: "Not quite",
    answerIs: "Answer:",
    streakLabel: "Current Streak",
    bestStreakLabel: "Best Streak",
    accuracyLabel: "Accuracy",
    answeredLabel: "Total Answered",
    masteredLabel: "Mastered",
    srsDueLabel: "Due for Review (SRS)",
    heatmapTitle: "14-Day Practice Heatmap",
    weakestTitle: "Needs Practice",
    weakestEmpty: "No weak characters yet — keep practicing!",
    resetProgress: "Reset Progress",
    resetDone: "Progress reset",
    minUnit: "min",
    includeDakuten: "Dakuten & Handakuten (゛/゜)",
    includeDakutenDesc: "Include voiced kana such as が, ざ, だ, ば, ぱ",
    includeYoon: "Yōon Combinations (きゃ・しゅ・ちょ)",
    includeYoonDesc: "Include combined kana syllables in Hiragana & Katakana",
    dailyGoalLabel: "Daily Goal",
    dailyGoalDesc: "Target number of questions to answer each day",
    todayProgress: "Today",
    goalReached: "Daily goal reached!",
    subtitle: "Learn Japanese",
    dayStreakUnit: "day streak",
    todayUnit: "today",
    chartHiragana: "\u3042 Hiragana",
    chartKatakana: "\u30A2 Katakana",
    chartKanji: "\u6F22 Kanji",
  },
  id: {
    appTitle: "Kana Pop — Belajar Jepang",
    topBarTitle: "Kana Pop — Pengaturan Minigame Jepang",
    tabLearn: "Belajar",
    tabChart: "Daftar",
    tabStats: "Progres",
    enableQuiz: "Pop-up Kuis Berkala",
    enableQuizDesc: "Munculkan panel kuis bahasa Jepang di tengah layar secara otomatis",
    intervalLabel: "Interval Muncul",
    intervalDesc: "Seberapa sering panel kuis muncul",
    stepLabel: "Tahap Belajar",
    stepDesc: "Mulai dari Hiragana, lanjut Katakana, sampai Kanji sehari-hari",
    step1: "Step 1 · Hiragana",
    step2: "Step 2 · Katakana",
    step3: "Step 3 · Kanji Sehari-hari",
    step4: "Step 4 · Campuran",
    modeLabel: "Mode Jawab",
    modeDesc: "Ketik romaji, pilihan ganda 4 opsi, atau campuran",
    modeType: "Ketik",
    modeChoice: "Pilihan",
    modeMixed: "Campur",
    pauseFullscreen: "Jeda saat Fullscreen",
    pauseFullscreenDesc: "Tidak muncul saat main game atau nonton layar penuh",
    soundChime: "Suara Benar",
    soundChimeDesc: "Putar nada lembut saat jawaban benar",
    practiceNow: "Latihan Sekarang",
    quizPromptKana: "Apa bacaan romaji huruf ini?",
    quizPromptKanji: "Apa bacaan atau arti Kanji ini?",
    typePlaceholder: "Ketik romaji lalu tekan Enter...",
    checkBtn: "Cek",
    hintBtn: "Petunjuk",
    skipBtn: "Lewati",
    nextBtn: "Lanjut",
    correctLabel: "Benar!",
    wrongLabel: "Kurang tepat",
    answerIs: "Jawaban:",
    streakLabel: "Streak Saat Ini",
    bestStreakLabel: "Streak Terbaik",
    accuracyLabel: "Akurasi",
    answeredLabel: "Total Dijawab",
    masteredLabel: "Dikuasai",
    srsDueLabel: "Perlu Diulang (SRS)",
    heatmapTitle: "Heatmap Latihan 14 Hari",
    weakestTitle: "Perlu Latihan Lagi",
    weakestEmpty: "Belum ada huruf yang sering salah — mantap!",
    resetProgress: "Reset Progres",
    resetDone: "Progres direset",
    minUnit: "mnt",
    includeDakuten: "Dakuten & Handakuten (゛/゜)",
    includeDakutenDesc: "Sertakan huruf bertanda seperti が, ざ, だ, ば, ぱ",
    includeYoon: "Kombinasi Yōon (きゃ・しゅ・ちょ)",
    includeYoonDesc: "Sertakan huruf gabungan di Hiragana & Katakana",
    dailyGoalLabel: "Target Harian",
    dailyGoalDesc: "Jumlah soal target yang ingin dijawab setiap hari",
    todayProgress: "Hari ini",
    goalReached: "Target harian tercapai!",
    subtitle: "Belajar Bahasa Jepang",
    dayStreakUnit: "hari beruntun",
    todayUnit: "hari ini",
    chartHiragana: "\u3042 Hiragana",
    chartKatakana: "\u30A2 Katakana",
    chartKanji: "\u6F22 Kanji",
  },
  ja: {
    appTitle: "Kana Pop — 日本語学習",
    topBarTitle: "Kana Pop — 日本語ミニゲーム設定",
    tabLearn: "学習設定",
    tabChart: "一覧表",
    tabStats: "進捗",
    enableQuiz: "定期ポップアップクイズ",
    enableQuizDesc: "画面中央にミニ日本語クイズを自動表示します",
    intervalLabel: "表示間隔",
    intervalDesc: "クイズパネルが表示される頻度",
    stepLabel: "学習ステップ",
    stepDesc: "ひらがな・カタカナ・日常漢字へステップアップ",
    step1: "Step 1 · ひらがな",
    step2: "Step 2 · カタカナ",
    step3: "Step 3 · 日常漢字",
    step4: "Step 4 · ミックス復習",
    modeLabel: "回答モード",
    modeDesc: "ローマ字入力・4択・ミックスから選択",
    modeType: "入力",
    modeChoice: "4択",
    modeMixed: "ミックス",
    pauseFullscreen: "全画面時は一時停止",
    pauseFullscreenDesc: "ゲームや動画再生の邪魔をしません",
    soundChime: "正解チャイム",
    soundChimeDesc: "正解時にやさしい音を鳴らします",
    practiceNow: "今すぐ練習",
    quizPromptKana: "この文字のローマ字は？",
    quizPromptKanji: "この漢字の読み方・意味は？",
    typePlaceholder: "ローマ字を入力して Enter...",
    checkBtn: "確認",
    hintBtn: "ヒント",
    skipBtn: "スキップ",
    nextBtn: "次へ",
    correctLabel: "正解！",
    wrongLabel: "惜しい！",
    answerIs: "正解:",
    streakLabel: "現在の連続正解",
    bestStreakLabel: "最高連続正解",
    accuracyLabel: "正答率",
    answeredLabel: "総回答数",
    masteredLabel: "習得済み",
    srsDueLabel: "復習待ち (SRS)",
    heatmapTitle: "14日間の学習ヒートマップ",
    weakestTitle: "苦手な文字",
    weakestEmpty: "まだ苦手な文字はありません！",
    resetProgress: "進捗をリセット",
    resetDone: "リセットしました",
    minUnit: "分",
    includeDakuten: "濁音・半濁音（゛/゜）",
    includeDakutenDesc: "が・ざ・だ・ば・ぱなどの濁音を含める",
    includeYoon: "拗音（きゃ・しゅ・ちょ）",
    includeYoonDesc: "ひらがな・カタカナの拗音を含める",
    dailyGoalLabel: "1日の目標",
    dailyGoalDesc: "毎日回答する目標問題数",
    todayProgress: "今日",
    goalReached: "今日の目標を達成！",
    subtitle: "\u65e5\u672c\u8a9e\u3092\u5b66\u307c\u3046",
    dayStreakUnit: "\u65e5\u9023\u7d9a",
    todayUnit: "\u4eca\u65e5",
    chartHiragana: "\u3042 \u3072\u3089\u304c\u306a",
    chartKatakana: "\u30A2 \u30ab\u30bf\u30ab\u30ca",
    chartKanji: "\u6F22 \u6f22\u5b57",
  },
  ko: {
    appTitle: "Kana Pop — 일본어 학습",
    topBarTitle: "Kana Pop — 일본어 미니게임 설정",
    tabLearn: "학습 설정",
    tabChart: "문자표",
    tabStats: "진행률",
    enableQuiz: "주기적 팝업 퀴즈",
    enableQuizDesc: "화면 중앙에 일본어 미니 퀴즈를 자동으로 표시합니다",
    intervalLabel: "팝업 간격",
    intervalDesc: "퀴즈 패널이 나타나는 주기",
    stepLabel: "학습 단계",
    stepDesc: "히라가나 → 가타카나 → 일상 한자 순서로 학습",
    step1: "Step 1 · 히라가나",
    step2: "Step 2 · 가타카나",
    step3: "Step 3 · 일상 한자",
    step4: "Step 4 · 혼합 복습",
    modeLabel: "답변 방식",
    modeDesc: "로마자 입력, 4지선다, 또는 혼합 모드",
    modeType: "입력",
    modeChoice: "선택",
    modeMixed: "혼합",
    pauseFullscreen: "전체 화면 시 일시정지",
    pauseFullscreenDesc: "게임이나 영상 시청을 방해하지 않습니다",
    soundChime: "정답 알림음",
    soundChimeDesc: "정답 시 부드러운 효과음을 재생합니다",
    practiceNow: "지금 연습하기",
    quizPromptKana: "이 글자의 로마자 발음은?",
    quizPromptKanji: "이 한자의 읽기 또는 뜻은?",
    typePlaceholder: "로마자 입력 후 Enter...",
    checkBtn: "확인",
    hintBtn: "힌트",
    skipBtn: "건너뛰기",
    nextBtn: "다음",
    correctLabel: "정답!",
    wrongLabel: "아쉬워요",
    answerIs: "정답:",
    streakLabel: "현재 연속 정답",
    bestStreakLabel: "최고 연속 정답",
    accuracyLabel: "정확도",
    answeredLabel: "총 풀이 수",
    masteredLabel: "마스터",
    srsDueLabel: "복습 대기 (SRS)",
    heatmapTitle: "14일 연습 히트맵",
    weakestTitle: "약한 문자",
    weakestEmpty: "아직 약한 문자가 없습니다!",
    resetProgress: "진행률 초기화",
    resetDone: "초기화됨",
    minUnit: "분",
    includeDakuten: "탁음·반탁음 (゛/゜)",
    includeDakutenDesc: "が, ざ, だ, ば, ぱ 같은 탁음/반탁음 포함",
    includeYoon: "요음 조합 (きゃ・しゅ・ちょ)",
    includeYoonDesc: "히라가나·가타카나 요음 조합 포함",
    dailyGoalLabel: "일일 목표",
    dailyGoalDesc: "매일 풀고 싶은 목표 문제 수",
    todayProgress: "오늘",
    goalReached: "일일 목표 달성!",
    subtitle: "\uc77c\ubcf8\uc5b4 \ubc30\uc6b0\uae30",
    dayStreakUnit: "\uc77c \uc5f0\uc18d",
    todayUnit: "\uc624\ub298",
    chartHiragana: "\u3042 \ud788\ub77c\uac00\ub098",
    chartKatakana: "\u30A2 \uac00\ud0c0\uce74\ub098",
    chartKanji: "\u6F22 \ud55c\uc790",
  },
};

export function getJpStrings(lang: PavilionLang): JpUiStrings {
  return JP_I18N[lang] ?? JP_I18N.en;
}
