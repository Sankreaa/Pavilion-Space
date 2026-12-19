export type JpTrack = "hiragana" | "katakana" | "kanji" | "mixed";
export type JpInputMode = "type" | "choice" | "mixed";
export type JpKanaSub = "basic" | "dakuten" | "yoon";

export interface JpCard {
  id: string;
  track: "hiragana" | "katakana" | "kanji";
  sub?: JpKanaSub;
  char: string;
  romaji: string;
  accept: string[];
  reading?: string;
  meaning?: { en: string; id: string; ja: string; ko: string };
  example?: string;
}

export interface JpSettings {
  enabled: boolean;
  intervalMin: number;
  track: JpTrack;
  inputMode: JpInputMode;
  includeDakuten: boolean;
  includeYoon: boolean;
  dailyGoal: number;
  pauseFullscreen: boolean;
  soundChime: boolean;
}

export interface JpItemStat {
  correct: number;
  wrong: number;
  streak: number;
  intervalHours?: number;
  nextReviewAt?: number;
}

export interface JpProgress {
  streak: number;
  bestStreak: number;
  totalCorrect: number;
  totalWrong: number;
  dailyDate: string;
  dailyCount: number;
  dailyHistory?: Record<string, number>;
  items: Record<string, JpItemStat>;
}

export const JP_SETTINGS_KEY = "pavilion_jp_settings_v1";
export const JP_PROGRESS_KEY = "pavilion_jp_progress_v1";

export function todayKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export const DEFAULT_JP_SETTINGS: JpSettings = {
  enabled: false,
  intervalMin: 1,
  track: "hiragana",
  inputMode: "mixed",
  includeDakuten: true,
  includeYoon: false,
  dailyGoal: 20,
  pauseFullscreen: true,
  soundChime: true,
};

export const DEFAULT_JP_PROGRESS: JpProgress = {
  streak: 0,
  bestStreak: 0,
  totalCorrect: 0,
  totalWrong: 0,
  dailyDate: todayKey(),
  dailyCount: 0,
  items: {},
};

const HIRA_BASIC: Array<[string, string, string[]?]> = [
  ["あ", "a"], ["い", "i"], ["う", "u"], ["え", "e"], ["お", "o"],
  ["か", "ka"], ["き", "ki"], ["く", "ku"], ["け", "ke"], ["こ", "ko"],
  ["さ", "sa"], ["し", "shi", ["si"]], ["す", "su"], ["せ", "se"], ["そ", "so"],
  ["た", "ta"], ["ち", "chi", ["ti"]], ["つ", "tsu", ["tu"]], ["て", "te"], ["と", "to"],
  ["な", "na"], ["に", "ni"], ["ぬ", "nu"], ["ね", "ne"], ["の", "no"],
  ["は", "ha"], ["ひ", "hi"], ["ふ", "fu", ["hu"]], ["へ", "he"], ["ほ", "ho"],
  ["ま", "ma"], ["み", "mi"], ["む", "mu"], ["め", "me"], ["も", "mo"],
  ["や", "ya"], ["ゆ", "yu"], ["よ", "yo"],
  ["ら", "ra"], ["り", "ri"], ["る", "ru"], ["れ", "re"], ["ろ", "ro"],
  ["わ", "wa"], ["を", "wo", ["o"]], ["ん", "n", ["nn"]],
];

const HIRA_DAKUTEN: Array<[string, string, string[]?]> = [
  ["が", "ga"], ["ぎ", "gi"], ["ぐ", "gu"], ["げ", "ge"], ["ご", "go"],
  ["ざ", "za"], ["じ", "ji", ["zi"]], ["ず", "zu"], ["ぜ", "ze"], ["ぞ", "zo"],
  ["だ", "da"], ["ぢ", "ji", ["di", "dji"]], ["づ", "zu", ["du", "dzu"]], ["で", "de"], ["ど", "do"],
  ["ば", "ba"], ["び", "bi"], ["ぶ", "bu"], ["べ", "be"], ["ぼ", "bo"],
  ["ぱ", "pa"], ["ぴ", "pi"], ["ぷ", "pu"], ["ぺ", "pe"], ["ぽ", "po"],
];

const HIRA_YOON: Array<[string, string, string[]?]> = [
  ["きゃ", "kya"], ["きゅ", "kyu"], ["きょ", "kyo"],
  ["しゃ", "sha", ["sya"]], ["しゅ", "shu", ["syu"]], ["しょ", "sho", ["syo"]],
  ["ちゃ", "cha", ["tya", "cya"]], ["ちゅ", "chu", ["tyu", "cyu"]], ["ちょ", "cho", ["tyo", "cyo"]],
  ["にゃ", "nya"], ["にゅ", "nyu"], ["にょ", "nyo"],
  ["ひゃ", "hya"], ["ひゅ", "hyu"], ["ひょ", "hyo"],
  ["みゃ", "mya"], ["みゅ", "myu"], ["みょ", "myo"],
  ["りゃ", "rya"], ["りゅ", "ryu"], ["りょ", "ryo"],
  ["ぎゃ", "gya"], ["ぎゅ", "gyu"], ["ぎょ", "gyo"],
  ["じゃ", "ja", ["zya", "jya"]], ["じゅ", "ju", ["zyu", "jyu"]], ["じょ", "jo", ["zyo", "jyo"]],
  ["びゃ", "bya"], ["びゅ", "byu"], ["びょ", "byo"],
  ["ぴゃ", "pya"], ["ぴゅ", "pyu"], ["ぴょ", "pyo"],
];

const KATA_BASIC: Array<[string, string, string[]?]> = [
  ["ア", "a"], ["イ", "i"], ["ウ", "u"], ["エ", "e"], ["オ", "o"],
  ["カ", "ka"], ["キ", "ki"], ["ク", "ku"], ["ケ", "ke"], ["コ", "ko"],
  ["サ", "sa"], ["シ", "shi", ["si"]], ["ス", "su"], ["セ", "se"], ["ソ", "so"],
  ["タ", "ta"], ["チ", "chi", ["ti"]], ["ツ", "tsu", ["tu"]], ["テ", "te"], ["ト", "to"],
  ["ナ", "na"], ["ニ", "ni"], ["ヌ", "nu"], ["ネ", "ne"], ["ノ", "no"],
  ["ハ", "ha"], ["ヒ", "hi"], ["フ", "fu", ["hu"]], ["ヘ", "he"], ["ホ", "ho"],
  ["マ", "ma"], ["ミ", "mi"], ["ム", "mu"], ["メ", "me"], ["モ", "mo"],
  ["ヤ", "ya"], ["ユ", "yu"], ["ヨ", "yo"],
  ["ラ", "ra"], ["リ", "ri"], ["ル", "ru"], ["レ", "re"], ["ロ", "ro"],
  ["ワ", "wa"], ["ヲ", "wo", ["o"]], ["ン", "n", ["nn"]],
];

const KATA_DAKUTEN: Array<[string, string, string[]?]> = [
  ["ガ", "ga"], ["ギ", "gi"], ["グ", "gu"], ["ゲ", "ge"], ["ゴ", "go"],
  ["ザ", "za"], ["ジ", "ji", ["zi"]], ["ズ", "zu"], ["ゼ", "ze"], ["ゾ", "zo"],
  ["ダ", "da"], ["ヂ", "ji", ["di", "dji"]], ["ヅ", "zu", ["du", "dzu"]], ["デ", "de"], ["ド", "do"],
  ["バ", "ba"], ["ビ", "bi"], ["ブ", "bu"], ["ベ", "be"], ["ボ", "bo"],
  ["パ", "pa"], ["ピ", "pi"], ["プ", "pu"], ["ペ", "pe"], ["ポ", "po"],
];

const KATA_YOON: Array<[string, string, string[]?]> = [
  ["キャ", "kya"], ["キュ", "kyu"], ["キョ", "kyo"],
  ["シャ", "sha", ["sya"]], ["シュ", "shu", ["syu"]], ["ショ", "sho", ["syo"]],
  ["チャ", "cha", ["tya", "cya"]], ["チュ", "chu", ["tyu", "cyu"]], ["チョ", "cho", ["tyo", "cyo"]],
  ["ニャ", "nya"], ["ニュ", "nyu"], ["ニョ", "nyo"],
  ["ヒャ", "hya"], ["ヒュ", "hyu"], ["ヒョ", "hyo"],
  ["ミャ", "mya"], ["ミュ", "myu"], ["ミョ", "myo"],
  ["リャ", "rya"], ["リュ", "ryu"], ["リョ", "ryo"],
  ["ギャ", "gya"], ["ギュ", "gyu"], ["ギョ", "gyo"],
  ["ジャ", "ja", ["zya", "jya"]], ["ジュ", "ju", ["zyu", "jyu"]], ["ジョ", "jo", ["zyo", "jyo"]],
  ["ビャ", "bya"], ["ビュ", "byu"], ["ビョ", "byo"],
  ["ピャ", "pya"], ["ピュ", "pyu"], ["ピョ", "pyo"],
];

function mapKana(
  prefix: string,
  track: "hiragana" | "katakana",
  sub: JpKanaSub,
  list: Array<[string, string, string[]?]>,
): JpCard[] {
  return list.map(([char, romaji, alt], idx) => ({
    id: `${prefix}_${sub}_${romaji}_${idx}`,
    track,
    sub,
    char,
    romaji,
    accept: [romaji, ...(alt ?? [])],
  }));
}

export const HIRAGANA_CARDS: JpCard[] = [
  ...mapKana("hira", "hiragana", "basic", HIRA_BASIC),
  ...mapKana("hira", "hiragana", "dakuten", HIRA_DAKUTEN),
  ...mapKana("hira", "hiragana", "yoon", HIRA_YOON),
];

export const KATAKANA_CARDS: JpCard[] = [
  ...mapKana("kata", "katakana", "basic", KATA_BASIC),
  ...mapKana("kata", "katakana", "dakuten", KATA_DAKUTEN),
  ...mapKana("kata", "katakana", "yoon", KATA_YOON),
];

const KANJI_RAW: Array<[string, string, string[], string, [string, string, string, string], string]> = [
  ["日", "hi", ["nichi", "jitsu", "sun", "day", "hari", "matahari"], "ひ / にち", ["Day / Sun", "Hari / Matahari", "ひ・にち（太陽・日）", "날 / 해"], "毎日 (mainichi)"],
  ["月", "tsuki", ["getsu", "gatsu", "moon", "month", "bulan"], "つき / げつ", ["Moon / Month", "Bulan", "つき・げつ", "달 / 월"], "今月 (kongetsu)"],
  ["水", "mizu", ["sui", "water", "air"], "みず / すい", ["Water", "Air", "みず・すい", "물"], "水曜日 (suiyoubi)"],
  ["火", "hi", ["ka", "fire", "api"], "ひ / か", ["Fire", "Api", "ひ・か", "불"], "火曜日 (kayoubi)"],
  ["木", "ki", ["moku", "tree", "wood", "pohon", "kayu"], "き / もく", ["Tree / Wood", "Pohon / Kayu", "き・もく", "나무"], "木曜日 (mokuyoubi)"],
  ["金", "kane", ["kin", "gold", "money", "emas", "uang"], "かね / きん", ["Gold / Money", "Emas / Uang", "かね・きん", "금 / 돈"], "お金 (okane)"],
  ["土", "tsuchi", ["do", "earth", "soil", "tanah"], "つち / ど", ["Earth / Soil", "Tanah", "つち・ど", "흙 / 땅"], "土曜日 (doyoubi)"],
  ["人", "hito", ["jin", "nin", "person", "orang"], "ひと / じん", ["Person", "Orang", "ひと・じん", "사람"], "日本人 (nihonjin)"],
  ["山", "yama", ["san", "mountain", "gunung"], "やま / さん", ["Mountain", "Gunung", "やま・さん", "산"], "富士山 (fujisan)"],
  ["川", "kawa", ["sen", "river", "sungai"], "かわ / せん", ["River", "Sungai", "かわ・せん", "강"], "川口 (kawaguchi)"],
  ["口", "kuchi", ["kou", "mouth", "mulut"], "くち / こう", ["Mouth / Entrance", "Mulut / Pintu", "くち・こう", "입 / 출구"], "入口 (iriguchi)"],
  ["目", "me", ["moku", "eye", "mata"], "め / もく", ["Eye", "Mata", "め・もく", "눈"], "目的 (mokuteki)"],
  ["耳", "mimi", ["ji", "ear", "telinga"], "みみ / じ", ["Ear", "Telinga", "みみ・じ", "귀"], "耳 (mimi)"],
  ["手", "te", ["shu", "hand", "tangan"], "て / しゅ", ["Hand", "Tangan", "て・しゅ", "손"], "手紙 (tegami)"],
  ["足", "ashi", ["soku", "foot", "leg", "kaki"], "あし / そく", ["Foot / Leg", "Kaki", "あし・そく", "발 / 다리"], "足 (ashi)"],
  ["大", "ookii", ["dai", "tai", "big", "large", "besar"], "おお(きい) / だい", ["Big / Large", "Besar", "おおきい・だい", "크다"], "大学 (daigaku)"],
  ["小", "chiisai", ["shou", "ko", "small", "kecil"], "ちい(さい) / しょう", ["Small", "Kecil", "ちいさい・しょう", "작다"], "小学校 (shougakkou)"],
  ["中", "naka", ["chuu", "inside", "middle", "tengah", "dalam"], "なか / ちゅう", ["Inside / Middle", "Dalam / Tengah", "なか・ちゅう", "안 / 가운데"], "中心 (chuushin)"],
  ["上", "ue", ["jou", "up", "above", "atas"], "うえ / じょう", ["Up / Above", "Atas", "うえ・じょう", "위"], "上手 (jouzu)"],
  ["下", "shita", ["ka", "ge", "down", "below", "bawah"], "した / か", ["Down / Below", "Bawah", "した・か", "아래"], "地下鉄 (chikatetsu)"],
  ["左", "hidari", ["sa", "left", "kiri"], "ひだり / さ", ["Left", "Kiri", "ひだり・さ", "왼쪽"], "左手 (hidarite)"],
  ["右", "migi", ["u", "yuu", "right", "kanan"], "みぎ / う", ["Right", "Kanan", "みぎ・う", "오른쪽"], "右手 (migite)"],
  ["今", "ima", ["kon", "now", "sekarang"], "いま / こん", ["Now", "Sekarang", "いま・こん", "지금"], "今日 (kyou)"],
  ["年", "toshi", ["nen", "year", "tahun"], "とし / ねん", ["Year", "Tahun", "とし・ねん", "해 / 년"], "今年 (kotoshi)"],
  ["時", "toki", ["ji", "time", "hour", "waktu", "jam"], "とき / じ", ["Time / Hour", "Waktu / Jam", "とき・じ", "시간 / 시"], "時間 (jikan)"],
  ["分", "fun", ["bun", "pun", "wakaru", "minute", "menit"], "ふん / わ(かる)", ["Minute / Understand", "Menit / Mengerti", "ふん・わかる", "분 / 알다"], "十分 (juppun)"],
  ["円", "en", ["yen", "circle", "lingkaran"], "えん", ["Yen / Circle", "Yen / Lingkaran", "えん", "엔 / 원"], "百円 (hyakuen)"],
  ["本", "hon", ["moto", "book", "buku"], "ほん / もと", ["Book / Origin", "Buku / Asal", "ほん・もと", "책 / 근본"], "日本 (nihon)"],
  ["学", "manabu", ["gaku", "study", "learn", "belajar"], "まな(ぶ) / がく", ["Study / Learn", "Belajar", "まなぶ・がく", "배우다"], "学生 (gakusei)"],
  ["校", "kou", ["school", "sekolah"], "こう", ["School", "Sekolah", "こう", "학교"], "学校 (gakkou)"],
  ["生", "ikiru", ["sei", "shou", "nama", "life", "hidup"], "い(きる) / せい", ["Life / Birth", "Hidup / Lahir", "いきる・せい", "삶 / 생"], "先生 (sensei)"],
  ["先", "saki", ["sen", "ahead", "previous", "depan", "dulu"], "さき / せん", ["Ahead / Previous", "Depan / Sebelum", "さき・せん", "앞 / 먼저"], "先週 (senshuu)"],
  ["友", "tomo", ["yuu", "friend", "teman"], "とも / ゆう", ["Friend", "Teman", "とも・ゆう", "친구"], "友達 (tomodachi)"],
  ["家", "ie", ["uchi", "ka", "house", "home", "rumah"], "いえ / うち", ["House / Home", "Rumah", "いえ・うち", "집"], "家族 (kazoku)"],
  ["食", "taberu", ["shoku", "eat", "food", "makan"], "た(べる) / しょく", ["Eat / Food", "Makan / Makanan", "たべる・しょく", "먹다 / 음식"], "食べる (taberu)"],
  ["飲", "nomu", ["in", "drink", "minum"], "の(む) / いん", ["Drink", "Minum", "のむ・いん", "마시다"], "飲み物 (nomimono)"],
  ["見", "miru", ["ken", "see", "look", "lihat"], "み(る) / けん", ["See / Watch", "Melihat", "みる・けん", "보다"], "見る (miru)"],
  ["行", "iku", ["kou", "gyou", "go", "pergi"], "い(く) / こう", ["Go", "Pergi", "いく・こう", "가다"], "行く (iku)"],
  ["来", "kuru", ["rai", "come", "datang"], "く(る) / らい", ["Come", "Datang", "くる・らい", "오다"], "来年 (rainen)"],
  ["買", "kau", ["bai", "buy", "beli"], "か(う) / ばい", ["Buy", "Membeli", "かう・ばい", "사다"], "買い物 (kaimono)"],
  ["話", "hanasu", ["hanashi", "wa", "speak", "talk", "bicara"], "はな(す) / わ", ["Speak / Story", "Bicara / Cerita", "はなす・わ", "말하다 / 이야기"], "電話 (denwa)"],
  ["読", "yomu", ["doku", "read", "baca"], "よ(む) / どく", ["Read", "Membaca", "よむ・どく", "읽다"], "読書 (dokusho)"],
  ["書", "kaku", ["sho", "write", "tulis"], "か(く) / しょ", ["Write", "Menulis", "かく・しょ", "쓰다"], "辞書 (jisho)"],
  ["電", "den", ["electricity", "listrik"], "でん", ["Electricity", "Listrik", "でん", "전기"], "電車 (densha)"],
  ["車", "kuruma", ["sha", "car", "mobil"], "くるま / しゃ", ["Car / Vehicle", "Mobil / Kendaraan", "くるま・しゃ", "차 / 자동차"], "自転車 (jitensha)"],
  ["駅", "eki", ["station", "stasiun"], "えき", ["Station", "Stasiun", "えき", "역"], "東京駅 (toukyou-eki)"],
  ["天", "ten", ["ama", "heaven", "sky", "langit"], "てん", ["Sky / Heaven", "Langit", "てん", "하늘"], "天気 (tenki)"],
  ["気", "ki", ["ke", "spirit", "air", "perasaan"], "き", ["Spirit / Feeling", "Semangat / Perasaan", "き", "기운 / 마음"], "元気 (genki)"],
  ["雨", "ame", ["u", "rain", "hujan"], "あめ / う", ["Rain", "Hujan", "あめ・う", "비"], "大雨 (ooame)"],
  ["花", "hana", ["ka", "flower", "bunga"], "はな / か", ["Flower", "Bunga", "はな・か", "꽃"], "花火 (hanabi)"],
];

export const KANJI_CARDS: JpCard[] = KANJI_RAW.map(([char, romaji, alt, reading, m, example]) => ({
  id: `kanji_${char}`,
  track: "kanji",
  char,
  romaji,
  accept: [romaji, ...alt].map((x) => x.toLowerCase()),
  reading,
  meaning: { en: m[0], id: m[1], ja: m[2], ko: m[3] },
  example,
}));

function filterKana(cards: JpCard[], cfg?: Pick<JpSettings, "includeDakuten" | "includeYoon">): JpCard[] {
  const incDakuten = cfg?.includeDakuten ?? true;
  const incYoon = cfg?.includeYoon ?? false;
  return cards.filter((c) => {
    if (c.sub === "dakuten") return incDakuten;
    if (c.sub === "yoon") return incYoon;
    return true;
  });
}

export function getCardsForTrack(
  track: JpTrack,
  cfg?: Pick<JpSettings, "includeDakuten" | "includeYoon">,
): JpCard[] {
  if (track === "hiragana") return filterKana(HIRAGANA_CARDS, cfg);
  if (track === "katakana") return filterKana(KATAKANA_CARDS, cfg);
  if (track === "kanji") return KANJI_CARDS;
  return [...filterKana(HIRAGANA_CARDS, cfg), ...filterKana(KATAKANA_CARDS, cfg), ...KANJI_CARDS];
}

export function loadJpSettings(): JpSettings {
  try {
    const raw = localStorage.getItem(JP_SETTINGS_KEY);
    if (!raw) return DEFAULT_JP_SETTINGS;
    const p = JSON.parse(raw) as Partial<JpSettings>;
    return {
      enabled: typeof p.enabled === "boolean" ? p.enabled : DEFAULT_JP_SETTINGS.enabled,
      intervalMin: typeof p.intervalMin === "number" ? Math.max(1, Math.min(60, Math.round(p.intervalMin))) : 1,
      track: p.track === "hiragana" || p.track === "katakana" || p.track === "kanji" || p.track === "mixed" ? p.track : "hiragana",
      inputMode: p.inputMode === "type" || p.inputMode === "choice" || p.inputMode === "mixed" ? p.inputMode : "mixed",
      includeDakuten: typeof p.includeDakuten === "boolean" ? p.includeDakuten : true,
      includeYoon: typeof p.includeYoon === "boolean" ? p.includeYoon : false,
      dailyGoal: typeof p.dailyGoal === "number" ? Math.max(5, Math.min(200, Math.round(p.dailyGoal))) : 20,
      pauseFullscreen: typeof p.pauseFullscreen === "boolean" ? p.pauseFullscreen : true,
      soundChime: typeof p.soundChime === "boolean" ? p.soundChime : true,
    };
  } catch {
    return DEFAULT_JP_SETTINGS;
  }
}

export function saveJpSettings(next: JpSettings): void {
  try {
    localStorage.setItem(JP_SETTINGS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function loadJpProgress(): JpProgress {
  const today = todayKey();
  try {
    const raw = localStorage.getItem(JP_PROGRESS_KEY);
    if (!raw) return { ...DEFAULT_JP_PROGRESS, dailyDate: today };
    const p = JSON.parse(raw) as Partial<JpProgress>;
    const sameDay = p.dailyDate === today;
    return {
      streak: typeof p.streak === "number" ? p.streak : 0,
      bestStreak: typeof p.bestStreak === "number" ? p.bestStreak : 0,
      totalCorrect: typeof p.totalCorrect === "number" ? p.totalCorrect : 0,
      totalWrong: typeof p.totalWrong === "number" ? p.totalWrong : 0,
      dailyDate: today,
      dailyCount: sameDay && typeof p.dailyCount === "number" ? p.dailyCount : 0,
      dailyHistory: p.dailyHistory && typeof p.dailyHistory === "object" ? p.dailyHistory : {},
      items: p.items && typeof p.items === "object" ? p.items : {},
    };
  } catch {
    return { ...DEFAULT_JP_PROGRESS, dailyDate: today };
  }
}

export function saveJpProgress(next: JpProgress): void {
  try {
    localStorage.setItem(JP_PROGRESS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

/** Adaptive SRS picker: prioritizes missed or unmastered characters. */
export function pickNextCard(
  track: JpTrack,
  progress: JpProgress,
  excludeId?: string,
  cfg?: Pick<JpSettings, "includeDakuten" | "includeYoon">,
): JpCard {
  const pool = getCardsForTrack(track, cfg);
  const candidates = pool.length > 1 && excludeId ? pool.filter((c) => c.id !== excludeId) : pool;
  let totalWeight = 0;
  const now = Date.now();
  const weights = candidates.map((card) => {
    const st = progress.items[card.id];
    let w = 4;
    if (st) {
      const isDue = !st.nextReviewAt || st.nextReviewAt <= now;
      if (st.wrong > st.correct) w = isDue ? 12 : 6;
      else if (isDue) w = st.streak >= 3 ? 5 : 8;
      else if (st.streak >= 3) w = 1;
      else w = 2;
    }
    totalWeight += w;
    return w;
  });

  let r = Math.random() * totalWeight;
  for (let i = 0; i < candidates.length; i++) {
    r -= weights[i];
    if (r <= 0) return candidates[i];
  }
  return candidates[0];
}

export function buildChoices(
  card: JpCard,
  cfg?: Pick<JpSettings, "includeDakuten" | "includeYoon">,
): string[] {
  const pool = getCardsForTrack(card.track, cfg);
  const distractors: string[] = [];
  const used = new Set<string>([card.romaji]);
  let guard = 0;
  while (distractors.length < 3 && guard < 150) {
    guard++;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (!used.has(pick.romaji)) {
      used.add(pick.romaji);
      distractors.push(pick.romaji);
    }
  }
  const all = [card.romaji, ...distractors];
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all;
}

export function getTrackMastery(
  track: "hiragana" | "katakana" | "kanji",
  progress: JpProgress,
  cfg?: Pick<JpSettings, "includeDakuten" | "includeYoon">,
): { mastered: number; total: number } {
  const cards = getCardsForTrack(track, cfg);
  let mastered = 0;
  for (const c of cards) {
    if ((progress.items[c.id]?.streak ?? 0) >= 3) mastered++;
  }
  return { mastered, total: cards.length };
}


const SRS_STEPS_HOURS = [4, 12, 24, 72, 168];

export function computeNextSrsStat(prev: JpItemStat, isRight: boolean, now = Date.now()): JpItemStat {
  if (!isRight) {
    return {
      correct: prev.correct,
      wrong: prev.wrong + 1,
      streak: 0,
      intervalHours: 0,
      nextReviewAt: now,
    };
  }
  const nextStreak = prev.streak + 1;
  const stepIdx = Math.min(nextStreak - 1, SRS_STEPS_HOURS.length - 1);
  const intervalHours = SRS_STEPS_HOURS[stepIdx];
  return {
    correct: prev.correct + 1,
    wrong: prev.wrong,
    streak: nextStreak,
    intervalHours,
    nextReviewAt: now + intervalHours * 3600_000,
  };
}

export function getDueReviewCount(
  track: JpTrack,
  progress: JpProgress,
  cfg?: Pick<JpSettings, "includeDakuten" | "includeYoon">,
): number {
  const now = Date.now();
  const cards = getCardsForTrack(track, cfg);
  let due = 0;
  for (const c of cards) {
    const st = progress.items[c.id];
    if (st && (st.wrong > st.correct || (st.nextReviewAt !== undefined && st.nextReviewAt <= now))) {
      due++;
    }
  }
  return due;
}

export function getWeakestCards(progress: JpProgress, limit = 8): { card: JpCard; accuracy: number; wrong: number }[] {
  const allCards = getCardsForTrack("mixed", { includeDakuten: true, includeYoon: true });
  const cardMap = new Map(allCards.map((c) => [c.id, c]));
  const scored: { card: JpCard; accuracy: number; wrong: number }[] = [];
  for (const [id, st] of Object.entries(progress.items)) {
    if (st.wrong <= 0) continue;
    const card = cardMap.get(id);
    if (!card) continue;
    const total = st.correct + st.wrong;
    const accuracy = total > 0 ? Math.round((st.correct / total) * 100) : 0;
    scored.push({ card, accuracy, wrong: st.wrong });
  }
  scored.sort((a, b) => a.accuracy - b.accuracy || b.wrong - a.wrong);
  return scored.slice(0, limit);
}

export function getLast14DaysActivity(progress: JpProgress): { date: string; label: string; count: number }[] {
  const hist = progress.dailyHistory ?? {};
  const today = todayKey();
  const res: { date: string; label: string; count: number }[] = [];
  const base = new Date();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() - i);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    const key = `${y}-${m}-${day}`;
    const count = key === today ? Math.max(progress.dailyCount, hist[key] ?? 0) : (hist[key] ?? 0);
    res.push({ date: key, label: `${d.getDate()}/${d.getMonth() + 1}`, count });
  }
  return res;
}
