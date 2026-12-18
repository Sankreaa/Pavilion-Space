import { useEffect, useMemo, useState } from "react";
import { BookOpen, Flame, Grid3X3, Play, RotateCcw, Trophy } from "lucide-react";
import {
  DEFAULT_JP_PROGRESS,
  JP_PROGRESS_KEY,
  JP_SETTINGS_KEY,
  getCardsForTrack,
  getTrackMastery,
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
  const totalAnswered = progress.totalCorrect + progress.totalWrong;
  const accuracy = totalAnswered > 0 ? Math.round((progress.totalCorrect / totalAnswered) * 100) : 0;

  const today = todayKey();
  const dailyDone = progress.dailyDate === today ? progress.dailyCount : 0;
  const dailyPct = cfg.dailyGoal > 0 ? Math.min(100, Math.round((dailyDone / cfg.dailyGoal) * 100)) : 0;
  const goalMet = dailyDone >= cfg.dailyGoal;

  const chartCards = useMemo(() => getCardsForTrack(chartTab, cfg), [chartTab, cfg]);

  return (
    <div className="settings-app jp-app">
      <aside className="settings-app__sidebar">
        <div className="settings-app__brand">
          <span className="jp-brand-badge">あ</span>
          <div>
            <div className="settings-app__title">Kana Pop</div>
            <div className="settings-app__ver">
              🔥 {progress.streak} · 🎯 {dailyDone}/{cfg.dailyGoal}
            </div>
          </div>
        </div>

        <nav className="settings-app__nav">
          <button
            type="button"
            className={`settings-app__nav-item${tab === "learn" ? " is-active" : ""}`}
            onClick={() => setTab("learn")}
          >
            <BookOpen size={14} />
            <span>{jt.tabLearn}</span>
          </button>
          <button
            type="button"
            className={`settings-app__nav-item${tab === "chart" ? " is-active" : ""}`}
            onClick={() => setTab("chart")}
          >
            <Grid3X3 size={14} />
            <span>{jt.tabChart}</span>
          </button>
          <button
            type="button"
            className={`settings-app__nav-item${tab === "stats" ? " is-active" : ""}`}
            onClick={() => setTab("stats")}
          >
            <Trophy size={14} />
            <span>{jt.tabStats}</span>
          </button>
        </nav>

        <div className="settings-app__side-footer">
          <button
            type="button"
            className="jp-practice-btn"
            onClick={() => openJapaneseQuizWindow(true)}
          >
            <Play size={13} />
            <span>{jt.practiceNow}</span>
          </button>
        </div>
      </aside>

      <main className="settings-app__main">
        {tab === "learn" && (
          <div className="topbar-settings__list">
            <h2 className="settings-app__heading">{jt.appTitle}</h2>

            <div className="topbar-settings__row">
              <div className="topbar-settings__text">
                <span className="topbar-settings__label">{jt.enableQuiz}</span>
                <span className="topbar-settings__desc">{jt.enableQuizDesc}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={cfg.enabled}
                className={`topbar-switch${cfg.enabled ? " is-on" : ""}`}
                onClick={() => updateCfg({ enabled: !cfg.enabled })}
              >
                <span className="topbar-switch__thumb" />
              </button>
            </div>

            <div className="topbar-settings__row">
              <div className="topbar-settings__text">
                <span className="topbar-settings__label">{jt.intervalLabel}</span>
                <span className="topbar-settings__desc">{jt.intervalDesc}</span>
              </div>
              <div className="topbar-seg">
                {[1, 2, 5, 10, 15, 30].map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`topbar-seg__btn${cfg.intervalMin === m ? " is-active" : ""}`}
                    onClick={() => updateCfg({ intervalMin: m })}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="topbar-settings__row is-col">
              <div className="topbar-settings__text">
                <span className="topbar-settings__label">{jt.stepLabel}</span>
                <span className="topbar-settings__desc">{jt.stepDesc}</span>
              </div>
              <div className="jp-steps-grid">
                {(
                  [
                    { id: "hiragana" as JpTrack, label: jt.step1, sub: `${hiraM.mastered}/${hiraM.total}` },
                    { id: "katakana" as JpTrack, label: jt.step2, sub: `${kataM.mastered}/${kataM.total}` },
                    { id: "kanji" as JpTrack, label: jt.step3, sub: `${kanjiM.mastered}/${kanjiM.total}` },
                    {
                      id: "mixed" as JpTrack,
                      label: jt.step4,
                      sub: `${hiraM.mastered + kataM.mastered + kanjiM.mastered}/${hiraM.total + kataM.total + kanjiM.total}`,
                    },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    className={`jp-step-card${cfg.track === st.id ? " is-active" : ""}`}
                    onClick={() => updateCfg({ track: st.id })}
                  >
                    <span className="jp-step-card__title">{st.label}</span>
                    <span className="jp-step-card__sub">
                      {jt.masteredLabel}: {st.sub}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="topbar-settings__row">
              <div className="topbar-settings__text">
                <span className="topbar-settings__label">{jt.includeDakuten}</span>
                <span className="topbar-settings__desc">{jt.includeDakutenDesc}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={cfg.includeDakuten}
                className={`topbar-switch${cfg.includeDakuten ? " is-on" : ""}`}
                onClick={() => updateCfg({ includeDakuten: !cfg.includeDakuten })}
              >
                <span className="topbar-switch__thumb" />
              </button>
            </div>

            <div className="topbar-settings__row">
              <div className="topbar-settings__text">
                <span className="topbar-settings__label">{jt.includeYoon}</span>
                <span className="topbar-settings__desc">{jt.includeYoonDesc}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={cfg.includeYoon}
                className={`topbar-switch${cfg.includeYoon ? " is-on" : ""}`}
                onClick={() => updateCfg({ includeYoon: !cfg.includeYoon })}
              >
                <span className="topbar-switch__thumb" />
              </button>
            </div>

            <div className="topbar-settings__row">
              <div className="topbar-settings__text">
                <span className="topbar-settings__label">{jt.dailyGoalLabel}</span>
                <span className="topbar-settings__desc">{jt.dailyGoalDesc}</span>
              </div>
              <div className="topbar-seg">
                {[10, 20, 30, 50].map((g) => (
                  <button
                    key={g}
                    type="button"
                    className={`topbar-seg__btn${cfg.dailyGoal === g ? " is-active" : ""}`}
                    onClick={() => updateCfg({ dailyGoal: g })}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            <div className="topbar-settings__row">
              <div className="topbar-settings__text">
                <span className="topbar-settings__label">{jt.modeLabel}</span>
                <span className="topbar-settings__desc">{jt.modeDesc}</span>
              </div>
              <div className="topbar-seg">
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
                    className={`topbar-seg__btn${cfg.inputMode === m.id ? " is-active" : ""}`}
                    onClick={() => updateCfg({ inputMode: m.id })}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="topbar-settings__row">
              <div className="topbar-settings__text">
                <span className="topbar-settings__label">{jt.pauseFullscreen}</span>
                <span className="topbar-settings__desc">{jt.pauseFullscreenDesc}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={cfg.pauseFullscreen}
                className={`topbar-switch${cfg.pauseFullscreen ? " is-on" : ""}`}
                onClick={() => updateCfg({ pauseFullscreen: !cfg.pauseFullscreen })}
              >
                <span className="topbar-switch__thumb" />
              </button>
            </div>

            <div className="topbar-settings__row">
              <div className="topbar-settings__text">
                <span className="topbar-settings__label">{jt.soundChime}</span>
                <span className="topbar-settings__desc">{jt.soundChimeDesc}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={cfg.soundChime}
                className={`topbar-switch${cfg.soundChime ? " is-on" : ""}`}
                onClick={() => updateCfg({ soundChime: !cfg.soundChime })}
              >
                <span className="topbar-switch__thumb" />
              </button>
            </div>
          </div>
        )}

        {tab === "chart" && (
          <div className="topbar-settings__list">
            <div className="jp-chart-head">
              <h2 className="settings-app__heading">{jt.tabChart}</h2>
              <div className="topbar-seg">
                {(["hiragana", "katakana", "kanji"] as const).map((ct) => (
                  <button
                    key={ct}
                    type="button"
                    className={`topbar-seg__btn${chartTab === ct ? " is-active" : ""}`}
                    onClick={() => setChartTab(ct)}
                  >
                    {ct === "hiragana" ? "あ" : ct === "katakana" ? "ア" : "漢"}
                  </button>
                ))}
              </div>
            </div>

            <div className={`jp-chart-grid${chartTab === "kanji" ? " is-kanji" : ""}`}>
              {chartCards.map((c) => {
                const st = progress.items[c.id];
                const mastered = (st?.streak ?? 0) >= 3;
                return (
                  <div
                    key={c.id}
                    className={`jp-chart-cell${mastered ? " is-mastered" : ""}`}
                    title={c.meaning ? `${c.char} (${c.reading}) — ${c.meaning[prefs.language]}` : `${c.char} = ${c.romaji}`}
                  >
                    <span className="jp-chart-cell__char">{c.char}</span>
                    <span className="jp-chart-cell__romaji">
                      {c.meaning ? c.meaning[prefs.language].split(" / ")[0] : c.romaji}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === "stats" && (
          <div className="topbar-settings__list">
            <h2 className="settings-app__heading">{jt.tabStats}</h2>

            <div className="jp-stats-grid">
              <div className="jp-stat-box">
                <Flame size={15} />
                <div className="jp-stat-box__val">{progress.streak}</div>
                <div className="jp-stat-box__lbl">{jt.streakLabel}</div>
              </div>
              <div className="jp-stat-box">
                <Trophy size={15} />
                <div className="jp-stat-box__val">{progress.bestStreak}</div>
                <div className="jp-stat-box__lbl">{jt.bestStreakLabel}</div>
              </div>
              <div className="jp-stat-box">
                <div className="jp-stat-box__val">{accuracy}%</div>
                <div className="jp-stat-box__lbl">{jt.accuracyLabel}</div>
              </div>
              <div className="jp-stat-box">
                <div className="jp-stat-box__val">{totalAnswered}</div>
                <div className="jp-stat-box__lbl">{jt.answeredLabel}</div>
              </div>
            </div>

            <div className="topbar-settings__row is-col">
              <div className="jp-prog-head">
                <span>🎯 {jt.todayProgress}</span>
                <span>
                  {dailyDone}/{cfg.dailyGoal} {goalMet ? `· ${jt.goalReached}` : `(${dailyPct}%)`}
                </span>
              </div>
              <div className="topbar-monitor__bar">
                <div
                  className={`topbar-monitor__fill ${goalMet ? "is-ram" : "is-cpu"}`}
                  style={{ width: `${dailyPct}%` }}
                />
              </div>
            </div>

            {[
              { label: jt.step1, m: hiraM },
              { label: jt.step2, m: kataM },
              { label: jt.step3, m: kanjiM },
            ].map((row) => {
              const pct = row.m.total > 0 ? Math.round((row.m.mastered / row.m.total) * 100) : 0;
              return (
                <div key={row.label} className="topbar-settings__row is-col">
                  <div className="jp-prog-head">
                    <span>{row.label}</span>
                    <span>
                      {row.m.mastered}/{row.m.total} ({pct}%)
                    </span>
                  </div>
                  <div className="topbar-monitor__bar">
                    <div className="topbar-monitor__fill is-cpu" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}

            <div className="topbar-settings__row">
              <div className="topbar-settings__text">
                <span className="topbar-settings__label">{jt.resetProgress}</span>
                {resetNote && <span className="topbar-settings__desc">{jt.resetDone}</span>}
              </div>
              <button
                type="button"
                className="topbar-settings__btn is-danger"
                onClick={() => {
                  const fresh = { ...DEFAULT_JP_PROGRESS, dailyDate: todayKey() };
                  saveJpProgress(fresh);
                  setProgress(fresh);
                  setResetNote(true);
                  window.setTimeout(() => setResetNote(false), 1800);
                }}
              >
                <RotateCcw size={12} />
                <span>{jt.resetProgress}</span>
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
