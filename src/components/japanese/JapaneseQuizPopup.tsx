import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Lightbulb, Sparkles, X } from "lucide-react";
import {
  buildChoices,
  loadJpProgress,
  loadJpSettings,
  pickNextCard,
  saveJpProgress,
  todayKey,
  type JpCard,
  type JpProgress,
} from "../../data/japaneseData";
import { getJpStrings } from "../../i18n/japaneseI18n";
import { closeJapaneseQuizWindow, usePavilionPrefs } from "../../hooks/useSystem";
import { playFocusChime } from "../../utils/ambientAudio";

export function JapaneseQuizPopup() {
  const [prefs] = usePavilionPrefs();
  const jt = useMemo(() => getJpStrings(prefs.language), [prefs.language]);
  const [settings] = useState(() => loadJpSettings());
  const [progress, setProgress] = useState<JpProgress>(() => loadJpProgress());
  const [card, setCard] = useState<JpCard>(() => {
    const cfg = loadJpSettings();
    return pickNextCard(cfg.track, loadJpProgress(), undefined, cfg);
  });
  const [useChoice, setUseChoice] = useState<boolean>(() => {
    const mode = loadJpSettings().inputMode;
    if (mode === "choice") return true;
    if (mode === "type") return false;
    return Math.random() < 0.5;
  });
  const [choices, setChoices] = useState<string[]>(() => buildChoices(card, settings));
  const [answer, setAnswer] = useState("");
  const [showHint, setShowHint] = useState(false);
  const [result, setResult] = useState<null | "correct" | "wrong">(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const loadNewCard = (prevProgress: JpProgress, excludeId?: string) => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    const nextCard = pickNextCard(settings.track, prevProgress, excludeId, settings);
    const nextChoice =
      settings.inputMode === "choice"
        ? true
        : settings.inputMode === "type"
          ? false
          : Math.random() < 0.5;
    setCard(nextCard);
    setUseChoice(nextChoice);
    setChoices(buildChoices(nextCard, settings));
    setAnswer("");
    setShowHint(false);
    setResult(null);
    window.setTimeout(() => inputRef.current?.focus(), 30);
  };

  useEffect(() => {
    if (!useChoice) {
      inputRef.current?.focus();
    }
    return () => {
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    };
  }, [useChoice]);

  const submitAnswer = (raw: string) => {
    if (result !== null) return;
    const cleaned = raw.trim().toLowerCase();
    if (!cleaned) return;

    const isRight = card.accept.includes(cleaned);
    const prevStat = progress.items[card.id] ?? { correct: 0, wrong: 0, streak: 0 };
    const nextStreak = isRight ? progress.streak + 1 : 0;
    const today = todayKey();
    const prevDaily = progress.dailyDate === today ? progress.dailyCount : 0;
    const nextProgress: JpProgress = {
      streak: nextStreak,
      bestStreak: Math.max(progress.bestStreak, nextStreak),
      totalCorrect: progress.totalCorrect + (isRight ? 1 : 0),
      totalWrong: progress.totalWrong + (isRight ? 0 : 1),
      dailyDate: today,
      dailyCount: prevDaily + 1,
      items: {
        ...progress.items,
        [card.id]: {
          correct: prevStat.correct + (isRight ? 1 : 0),
          wrong: prevStat.wrong + (isRight ? 0 : 1),
          streak: isRight ? prevStat.streak + 1 : 0,
        },
      },
    };
    setProgress(nextProgress);
    saveJpProgress(nextProgress);
    setResult(isRight ? "correct" : "wrong");

    if (isRight) {
      if (settings.soundChime) playFocusChime();
      closeTimerRef.current = window.setTimeout(() => {
        closeJapaneseQuizWindow();
      }, 1200);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeJapaneseQuizWindow();
        return;
      }
      if (result !== null && e.key === "Enter") {
        e.preventDefault();
        closeJapaneseQuizWindow();
        return;
      }
      if (useChoice && result === null && ["1", "2", "3", "4"].includes(e.key)) {
        const pick = choices[Number(e.key) - 1];
        if (pick) submitAnswer(pick);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [useChoice, choices, result, card, progress]);

  const trackBadge =
    card.track === "hiragana"
      ? jt.step1
      : card.track === "katakana"
        ? jt.step2
        : jt.step3;

  const today = todayKey();
  const dailyDone = progress.dailyDate === today ? progress.dailyCount : 0;

  return (
    <div className="jp-popup-shell">
      <div className={`jp-popup${result === "correct" ? " is-correct" : result === "wrong" ? " is-wrong" : ""}`}>
        <div className="jp-popup__head">
          <span className="jp-popup__badge">{trackBadge}</span>
          <div className="jp-popup__right">
            <span className="jp-popup__streak" title={jt.todayProgress}>
              🎯 {dailyDone}/{settings.dailyGoal}
            </span>
            <span className="jp-popup__streak">🔥 {progress.streak}</span>
            <button
              type="button"
              className="jp-popup__close"
              title={jt.skipBtn}
              onClick={() => closeJapaneseQuizWindow()}
            >
              <X size={14} />
            </button>
          </div>
        </div>

        <div className="jp-popup__prompt">
          {card.track === "kanji" ? jt.quizPromptKanji : jt.quizPromptKana}
        </div>

        <div className="jp-popup__char">{card.char}</div>

        {showHint && result === null && (
          <div className="jp-popup__hint">
            {card.track === "kanji"
              ? `${card.reading ?? ""} · ${card.meaning?.[prefs.language] ?? ""}`
              : `${card.romaji[0].toUpperCase()}… (${card.romaji.length})`}
          </div>
        )}

        {result === null ? (
          useChoice ? (
            <div className="jp-popup__choices">
              {choices.map((opt, i) => (
                <button
                  key={opt}
                  type="button"
                  className="jp-popup__choice"
                  onClick={() => submitAnswer(opt)}
                >
                  <span className="jp-popup__choice-key">{i + 1}</span>
                  <span>{opt}</span>
                </button>
              ))}
            </div>
          ) : (
            <form
              className="jp-popup__form"
              onSubmit={(e) => {
                e.preventDefault();
                submitAnswer(answer);
              }}
            >
              <input
                ref={inputRef}
                type="text"
                autoFocus
                className="jp-popup__input"
                placeholder={jt.typePlaceholder}
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
              />
              <button type="submit" className="jp-popup__submit">
                {jt.checkBtn}
              </button>
            </form>
          )
        ) : (
          <div className={`jp-popup__feedback is-${result}`}>
            <div className="jp-popup__fb-title">
              {result === "correct" ? <Check size={15} /> : <Sparkles size={15} />}
              <span>{result === "correct" ? jt.correctLabel : jt.wrongLabel}</span>
            </div>
            <div className="jp-popup__fb-detail">
              <strong>{card.romaji}</strong>
              {card.reading ? ` · ${card.reading}` : ""}
              {card.meaning ? ` — ${card.meaning[prefs.language]}` : ""}
            </div>
            {card.example && <div className="jp-popup__fb-ex">{card.example}</div>}
          </div>
        )}

        <div className="jp-popup__footer">
          {result === null ? (
            <>
              <button
                type="button"
                className="jp-popup__link"
                onClick={() => setShowHint(true)}
              >
                <Lightbulb size={12} />
                <span>{jt.hintBtn}</span>
              </button>
              <button
                type="button"
                className="jp-popup__link"
                onClick={() => closeJapaneseQuizWindow()}
              >
                {jt.skipBtn} (Esc)
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="jp-popup__link"
                onClick={() => loadNewCard(progress, card.id)}
              >
                {jt.nextBtn} →
              </button>
              <button
                type="button"
                className="jp-popup__link"
                onClick={() => closeJapaneseQuizWindow()}
              >
                OK (Esc)
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
