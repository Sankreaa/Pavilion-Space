import { useEffect, useMemo, useState } from "react";
import { BarChart2, BookOpen, Flame, Play, RotateCcw, Trophy } from "lucide-react";
import {
  DEFAULT_JP_PROGRESS,
  JP_PROGRESS_KEY,
  JP_SETTINGS_KEY,
  getCardsForTrack,
  getDueReviewCount,
  getLast14DaysActivity,
  getTrackMastery,
  getWeakestCards,
  loadJpProgress,
  loadJpSettings,
  saveJpProgress,
  saveJpSettings,
  todayKey,
  type JpInputMode,
  type JpProgress,
  type JpSettings,
  type JpTrack,
} from "../../data/japaneseData";
import { getJpStrings } from "../../i18n/japaneseI18n";
import { openJapaneseQuizWindow, usePavilionPrefs } from "../../hooks/useSystem";

type JpTab = "learn" | "chart" | "stats";
type ChartTab = "hiragana" | "katakana" | "kanji";

export function JapaneseWindow() {
  const [prefs] = usePavilionPrefs();
  const jt = useMemo(() => getJpStrings(prefs.language), [prefs.language]);
  const [tab, setTab] = useState<JpTab>("learn");
  const [chartTab, setChartTab] = useState<ChartTab>("hiragana");
  const [cfg, setCfg] = useState<JpSettings>(() => loadJpSettings());
  const [progress, setProgress] = useState<JpProgress>(() => loadJpProgress());
  const [resetNote, setResetNote] = useState(false);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === JP_SETTINGS_KEY) setCfg(loadJpSettings());
      if (e.key === JP_PROGRESS_KEY) setProgress(loadJpProgress());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const updateCfg = (patch: Partial<JpSettings>) => {
    setCfg((prev) => {
      const next = { ...prev, ...patch };
      saveJpSettings(next);
      return next;
    });
  };

  const hiraM = getTrackMastery("hiragana", progress, cfg);
  const kataM = getTrackMastery("katakana", progress, cfg);
  const kanjiM = getTrackMastery("kanji", progress, cfg);
  const dueCount = getDueReviewCount(cfg.track, progress, cfg);
  const heatmapDays = getLast14DaysActivity(progress);
  const weakestCards = getWeakestCards(progress, 8);
  const mixedMastered = hiraM.mastered + kataM.mastered + kanjiM.mastered;
  const mixedTotal = hiraM.total + kataM.total + kanjiM.total;

  const totalAnswered = progress.totalCorrect + progress.totalWrong;
  const accuracy = totalAnswered > 0 ? Math.round((progress.totalCorrect / totalAnswered) * 100) : 0;

  const today = todayKey();
  const dailyDone = progress.dailyDate === today ? progress.dailyCount : 0;
  const dailyPct = cfg.dailyGoal > 0 ? Math.min(100, Math.round((dailyDone / cfg.dailyGoal) * 100)) : 0;
  const goalMet = dailyDone >= cfg.dailyGoal;

  const chartCards = useMemo(() => getCardsForTrack(chartTab, cfg), [chartTab, cfg]);

  const stepCards = [
    {
      id: "hiragana" as JpTrack,
      glyph: "\u3042",
      title: jt.step1,
      mastered: hiraM.mastered,
      total: hiraM.total,
    },
    {
      id: "katakana" as JpTrack,
      glyph: "\u30A2",
      title: jt.step2,
      mastered: kataM.mastered,
      total: kataM.total,
    },
    {
      id: "kanji" as JpTrack,
      glyph: "\u65E5",
      title: jt.step3,
      mastered: kanjiM.mastered,
      total: kanjiM.total,
    },
    {
      id: "mixed" as JpTrack,
      glyph: "\u6DF7",
      title: jt.step4,
      mastered: mixedMastered,
      total: mixedTotal,
    },
  ];

  return (
    <div className="jp-desk">
      {/* Top Header */}
      <header className="jp-desk__header">
        <div className="jp-desk__brand">
          <span className="jp-desk__badge" aria-hidden="true">{"\u3042"}</span>
          <div className="jp-desk__brand-text">
            <h1 className="jp-desk__title">Kana Pop</h1>
            <span className="jp-desk__subtitle">{jt.subtitle}</span>
          </div>
        </div>

        <div className="jp-desk__header-right">
          <div className="jp-desk__header-stats">
            <span className="jp-desk__hstat">
              <strong>{progress.streak}</strong> {jt.dayStreakUnit}
            </span>
            <span className="jp-desk__hstat">
              <strong>{dailyDone}/{cfg.dailyGoal}</strong> {jt.todayUnit}
            </span>
          </div>
          <button
            type="button"
            className="jp-desk__cta"
            onClick={() => openJapaneseQuizWindow(true)}
          >
            <Play size={13} fill="currentColor" strokeWidth={2} />
            <span>{jt.practiceNow}</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="jp-desk__body">
        {tab === "learn" && (
          <div className="jp-desk__split">
            {/* Left Column: Learning Step */}
            <aside className="jp-desk__steps-col">
              <div className="jp-desk__col-head">
                <h2 className="jp-desk__col-title">{jt.stepLabel}</h2>
                <p className="jp-desk__col-desc">{jt.stepDesc}</p>
              </div>

              <div className="jp-desk__steps-list">
                {stepCards.map((st) => {
                  const pct = st.total > 0 ? Math.min(100, Math.round((st.mastered / st.total) * 100)) : 0;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      className={`jp-desk__step${cfg.track === st.id ? " is-active" : ""}`}
                      onClick={() => updateCfg({ track: st.id })}
                    >
                      <span className="jp-desk__step-glyph">{st.glyph}</span>
                      <div className="jp-desk__step-info">
                        <span className="jp-desk__step-title">{st.title}</span>
                        <span className="jp-desk__step-sub">
                          {jt.masteredLabel}: {st.mastered}/{st.total}
                        </span>
                        <div className="jp-desk__step-track">
                          <div className="jp-desk__step-fill" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>

            {/* Right Column: Quiz Settings */}
            <section className="jp-desk__settings-col">
              <div className="jp-desk__row">
                <div className="jp-desk__row-info">
                  <span className="jp-desk__row-label">{jt.enableQuiz}</span>
                  <span className="jp-desk__row-desc">{jt.enableQuizDesc}</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={cfg.enabled}
                  className={`jp-desk__switch${cfg.enabled ? " is-on" : ""}`}
                  onClick={() => updateCfg({ enabled: !cfg.enabled })}
                >
                  <span className="jp-desk__thumb" />
                </button>
              </div>

              <div className="jp-desk__row">
                <div className="jp-desk__row-info">
                  <span className="jp-desk__row-label">{jt.intervalLabel}</span>
                  <span className="jp-desk__row-desc">{jt.intervalDesc}</span>
                </div>
                <div className="jp-desk__pills">
                  {[1, 2, 5, 10, 15, 30].map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={`jp-desk__pill${cfg.intervalMin === m ? " is-active" : ""}`}
                      onClick={() => updateCfg({ intervalMin: m })}
                    >
                      {m}{jt.minUnit === "min" || jt.minUnit === "mnt" ? "m" : jt.minUnit}
                    </button>
                  ))}
                </div>
              </div>

              <div className="jp-desk__row">
                <div className="jp-desk__row-info">
                  <span className="jp-desk__row-label">{jt.includeDakuten}</span>
                  <span className="jp-desk__row-desc">{jt.includeDakutenDesc}</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={cfg.includeDakuten}
                  className={`jp-desk__switch${cfg.includeDakuten ? " is-on" : ""}`}
                  onClick={() => updateCfg({ includeDakuten: !cfg.includeDakuten })}
                >
                  <span className="jp-desk__thumb" />
                </button>
              </div>

              <div className="jp-desk__row">
                <div className="jp-desk__row-info">
                  <span className="jp-desk__row-label">{jt.includeYoon}</span>
                  <span className="jp-desk__row-desc">{jt.includeYoonDesc}</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={cfg.includeYoon}
                  className={`jp-desk__switch${cfg.includeYoon ? " is-on" : ""}`}
                  onClick={() => updateCfg({ includeYoon: !cfg.includeYoon })}
                >
                  <span className="jp-desk__thumb" />
                </button>
              </div>

              <div className="jp-desk__row">
                <div className="jp-desk__row-info">
                  <span className="jp-desk__row-label">{jt.dailyGoalLabel}</span>
                  <span className="jp-desk__row-desc">{jt.dailyGoalDesc}</span>
                </div>
                <div className="jp-desk__pills">
                  {[10, 20, 30, 50].map((g) => (
                    <button
                      key={g}
                      type="button"
                      className={`jp-desk__pill${cfg.dailyGoal === g ? " is-active" : ""}`}
                      onClick={() => updateCfg({ dailyGoal: g })}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              <div className="jp-desk__row">
                <div className="jp-desk__row-info">
                  <span className="jp-desk__row-label">{jt.modeLabel}</span>
                  <span className="jp-desk__row-desc">{jt.modeDesc}</span>
                </div>
                <div className="jp-desk__pills">
                  {(
                    [
                      { id: "type" as JpInputMode, label: jt.modeType },
                      { id: "choice" as JpInputMode, label: jt.modeChoice },
                      { id: "mixed" as JpInputMode, label: jt.modeMixed },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`jp-desk__pill${cfg.inputMode === m.id ? " is-active" : ""}`}
                      onClick={() => updateCfg({ inputMode: m.id })}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="jp-desk__row">
                <div className="jp-desk__row-info">
                  <span className="jp-desk__row-label">{jt.pauseFullscreen}</span>
                  <span className="jp-desk__row-desc">{jt.pauseFullscreenDesc}</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={cfg.pauseFullscreen}
                  className={`jp-desk__switch${cfg.pauseFullscreen ? " is-on" : ""}`}
                  onClick={() => updateCfg({ pauseFullscreen: !cfg.pauseFullscreen })}
                >
                  <span className="jp-desk__thumb" />
                </button>
              </div>

              <div className="jp-desk__row">
                <div className="jp-desk__row-info">
                  <span className="jp-desk__row-label">{jt.soundChime}</span>
                  <span className="jp-desk__row-desc">{jt.soundChimeDesc}</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={cfg.soundChime}
                  className={`jp-desk__switch${cfg.soundChime ? " is-on" : ""}`}
                  onClick={() => updateCfg({ soundChime: !cfg.soundChime })}
                >
                  <span className="jp-desk__thumb" />
                </button>
              </div>
            </section>
          </div>
        )}

        {tab === "chart" && (
          <div className="jp-desk__single">
            <div className="jp-desk__section-head">
              <div>
                <h2 className="jp-desk__col-title">{jt.tabChart}</h2>
                <p className="jp-desk__col-desc">{jt.stepDesc}</p>
              </div>
              <div className="jp-desk__pills">
                {(["hiragana", "katakana", "kanji"] as const).map((ct) => (
                  <button
                    key={ct}
                    type="button"
                    className={`jp-desk__pill${chartTab === ct ? " is-active" : ""}`}
                    onClick={() => setChartTab(ct)}
                  >
                    {ct === "hiragana" ? jt.chartHiragana : ct === "katakana" ? jt.chartKatakana : jt.chartKanji}
                  </button>
                ))}
              </div>
            </div>

            <div className={`jp-desk__chart-grid${chartTab === "kanji" ? " is-kanji" : ""}`}>
              {chartCards.map((c) => {
                const st = progress.items[c.id];
                const mastered = (st?.streak ?? 0) >= 3;
                return (
                  <div
                    key={c.id}
                    className={`jp-desk__chart-cell${mastered ? " is-mastered" : ""}`}
                    title={c.meaning ? `${c.char} (${c.reading}) ? ${c.meaning[prefs.language]}` : `${c.char} = ${c.romaji}`}
                  >
                    <span className="jp-desk__chart-char">{c.char}</span>
                    <span className="jp-desk__chart-romaji">
                      {c.meaning ? c.meaning[prefs.language].split(" / ")[0] : c.romaji}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === "stats" && (
          <div className="jp-desk__single">
            <div className="jp-desk__section-head">
              <div>
                <h2 className="jp-desk__col-title">{jt.tabStats}</h2>
                <p className="jp-desk__col-desc">{jt.todayProgress}</p>
              </div>
            </div>

            <div className="jp-desk__kpi-grid">
              <div className="jp-desk__kpi">
                <Flame size={16} className="jp-desk__kpi-icon" />
                <div className="jp-desk__kpi-val">{progress.streak}</div>
                <div className="jp-desk__kpi-lbl">{jt.streakLabel}</div>
              </div>
              <div className="jp-desk__kpi">
                <Trophy size={16} className="jp-desk__kpi-icon" />
                <div className="jp-desk__kpi-val">{progress.bestStreak}</div>
                <div className="jp-desk__kpi-lbl">{jt.bestStreakLabel}</div>
              </div>
              <div className="jp-desk__kpi">
                <BarChart2 size={16} className="jp-desk__kpi-icon" />
                <div className="jp-desk__kpi-val">{accuracy}%</div>
                <div className="jp-desk__kpi-lbl">{jt.accuracyLabel}</div>
              </div>
              <div className="jp-desk__kpi">
                <BookOpen size={16} className="jp-desk__kpi-icon" />
                <div className="jp-desk__kpi-val">{totalAnswered}</div>
                <div className="jp-desk__kpi-lbl">{jt.answeredLabel}</div>
              </div>
            </div>

            <div className="jp-desk__prog-card">
              <div className="jp-desk__prog-head">
                <span>{jt.todayProgress}</span>
                <span>
                  {dailyDone}/{cfg.dailyGoal} {goalMet ? `\u00B7 ${jt.goalReached}` : `(${dailyPct}%)`}
                </span>
              </div>
              <div className="jp-desk__step-track">
                <div className="jp-desk__step-fill" style={{ width: `${dailyPct}%` }} />
              </div>
            </div>

            <div className="jp-desk__prog-card">
              <div className="jp-desk__prog-head">
                <span>{jt.heatmapTitle}</span>
                <span>{jt.srsDueLabel}: {dueCount}</span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(14, 1fr)", gap: 5, marginTop: 8 }}>
                {heatmapDays.map((day) => {
                  const lvl = day.count === 0 ? 0 : day.count < 5 ? 1 : day.count < 12 ? 2 : day.count < 20 ? 3 : 4;
                  const bg =
                    lvl === 0 ? "rgba(128,128,128,0.16)" :
                    lvl === 1 ? "rgba(16,185,129,0.32)" :
                    lvl === 2 ? "rgba(16,185,129,0.55)" :
                    lvl === 3 ? "rgba(16,185,129,0.78)" :
                    "#10b981";
                  return (
                    <div
                      key={day.date}
                      title={`${day.date}: ${day.count}`}
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        gap: 4,
                      }}
                    >
                      <div style={{ width: "100%", height: 22, borderRadius: 5, background: bg }} />
                      <span style={{ fontSize: 9, opacity: 0.65 }}>{day.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="jp-desk__prog-card">
              <div className="jp-desk__prog-head">
                <span>{jt.weakestTitle}</span>
                <span>{weakestCards.length}</span>
              </div>
              {weakestCards.length === 0 ? (
                <div style={{ fontSize: 12, opacity: 0.65, marginTop: 6 }}>{jt.weakestEmpty}</div>
              ) : (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
                  {weakestCards.map(({ card, accuracy: acc }) => (
                    <div
                      key={card.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        padding: "4px 9px",
                        borderRadius: 8,
                        background: "rgba(239, 68, 68, 0.12)",
                        border: "1px solid rgba(239, 68, 68, 0.25)",
                        fontSize: 12,
                      }}
                    >
                      <strong style={{ fontSize: 15 }}>{card.char}</strong>
                      <span style={{ opacity: 0.8 }}>{card.romaji}</span>
                      <span style={{ fontSize: 10.5, opacity: 0.7 }}>{acc}%</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="jp-desk__prog-list">
              {[
                { label: jt.step1, m: hiraM },
                { label: jt.step2, m: kataM },
                { label: jt.step3, m: kanjiM },
              ].map((row) => {
                const pct = row.m.total > 0 ? Math.round((row.m.mastered / row.m.total) * 100) : 0;
                return (
                  <div key={row.label} className="jp-desk__prog-card">
                    <div className="jp-desk__prog-head">
                      <span>{row.label}</span>
                      <span>
                        {row.m.mastered}/{row.m.total} ({pct}%)
                      </span>
                    </div>
                    <div className="jp-desk__step-track">
                      <div className="jp-desk__step-fill" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="jp-desk__row" style={{ marginTop: 12 }}>
              <div className="jp-desk__row-info">
                <span className="jp-desk__row-label">{jt.resetProgress}</span>
                {resetNote && <span className="jp-desk__row-desc">{jt.resetDone}</span>}
              </div>
              <button
                type="button"
                className="jp-desk__danger-btn"
                onClick={() => {
                  const fresh = { ...DEFAULT_JP_PROGRESS, dailyDate: todayKey() };
                  saveJpProgress(fresh);
                  setProgress(fresh);
                  setResetNote(true);
                  window.setTimeout(() => setResetNote(false), 1800);
                }}
              >
                <RotateCcw size={13} />
                <span>{jt.resetProgress}</span>
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Bottom Tab Navigation */}
      <nav className="jp-desk__bottom-nav" aria-label="Kana Pop navigation">
        <button
          type="button"
          className={`jp-desk__nav-btn${tab === "learn" ? " is-active" : ""}`}
          onClick={() => setTab("learn")}
        >
          <BookOpen size={17} strokeWidth={2} />
          <span>{jt.tabLearn}</span>
        </button>
        <button
          type="button"
          className={`jp-desk__nav-btn${tab === "chart" ? " is-active" : ""}`}
          onClick={() => setTab("chart")}
        >
          <BarChart2 size={17} strokeWidth={2} />
          <span>{jt.tabChart}</span>
        </button>
        <button
          type="button"
          className={`jp-desk__nav-btn${tab === "stats" ? " is-active" : ""}`}
          onClick={() => setTab("stats")}
        >
          <Trophy size={17} strokeWidth={2} />
          <span>{jt.tabStats}</span>
        </button>
      </nav>
    </div>
  );
}
