// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createTownUiBase } from "../vendor/elderichor/town-ui-base/src/index.mjs";
import { bindGesture, loadScheme } from "./controls";
import { loadArcadeRecord, notePlay, saveArcadeRecord } from "./saves";
import { registerArcadeOffline } from "./offline";
import type { ArcadeShellOptions } from "./types";
import "./palette.css";
import "./shell.css";
import "../vendor/elderichor/town-ui-base/src/town-ui-base.css";

type Phase = "title" | "play" | "pause" | "settings";

export function ArcadeShell({
  gameId,
  title,
  lcdScanlines = true,
  enableOffline = false,
  children,
}: ArcadeShellOptions & { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>("title");
  const [record, setRecord] = useState(() => loadArcadeRecord(gameId));
  const [scheme, setScheme] = useState(() => loadScheme(gameId).current);
  const hudHost = useRef<HTMLDivElement | null>(null);
  const town = useRef<ReturnType<typeof createTownUiBase> | null>(null);

  const refresh = () => setRecord(loadArcadeRecord(gameId));

  useEffect(() => {
    document.documentElement.style.setProperty("--arcade-volume", String(record.volume));
    document.querySelectorAll("audio,video").forEach((el) => {
      (el as HTMLMediaElement).volume = record.volume;
    });
  }, [record.volume]);

  useEffect(() => {
    void registerArcadeOffline(enableOffline);
  }, [enableOffline]);

  useEffect(() => {
    if (phase !== "play" && phase !== "pause") return;
    if (!hudHost.current || town.current) return;
    try {
      town.current = createTownUiBase({
        mount: hudHost.current,
        storage: typeof localStorage === "undefined" ? undefined : localStorage,
        words: { menu: "Pause", more: "More", close: "Close", context: "Act" },
      });
      const pack = town.current.shell.slots.pack;
      pack.replaceChildren();
      const chip = document.createElement("span");
      chip.className = "arcade-hud-chip";
      chip.textContent = `${title} · Best ${record.bestScore}`;
      pack.appendChild(chip);
    } catch {
      town.current = null;
    }
    return () => {
      town.current?.destroy();
      town.current = null;
    };
  }, [phase, title, record.bestScore]);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === record.pauseKey || ev.key === "Escape") {
        if (phase === "play") setPhase("pause");
        else if (phase === "pause" || phase === "settings") setPhase(phase === "settings" ? "pause" : "play");
      }
      if (phase === "title" && (ev.key === record.confirmKey || ev.key === "Enter")) start();
    };
    const onPad = () => {
      const pads = navigator.getGamepads?.() ?? [];
      for (const pad of pads) {
        if (pad?.buttons?.[9]?.pressed) {
          if (phase === "play") setPhase("pause");
          else if (phase === "pause") setPhase("play");
        }
        if (phase === "title" && pad?.buttons?.[0]?.pressed) start();
      }
    };
    window.addEventListener("keydown", onKey);
    const timer = window.setInterval(onPad, 120);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearInterval(timer);
    };
  });

  const start = () => {
    notePlay(gameId);
    refresh();
    setPhase("play");
  };

  const showScanlines = lcdScanlines && record.scanlines && (phase === "play" || phase === "pause");

  const gestureRows = useMemo(() => Object.entries(scheme.bindings), [scheme]);

  return (
    <div className="arcade-shell" data-arcade-shell={gameId} data-phase={phase}>
      <div className="arcade-shell__stage">
        {phase === "title" && (
          <div className="arcade-title" data-testid="arcade-title">
            <div className="arcade-card">
              <h1>{title}</h1>
              <p>Best {record.bestScore} · Plays {record.plays}</p>
              <div className="arcade-actions">
                <button className="arcade-btn" type="button" onClick={start}>Play</button>
                <button className="arcade-btn arcade-btn--quiet" type="button" onClick={() => setPhase("settings")}>Settings</button>
              </div>
            </div>
          </div>
        )}
        <div className="arcade-shell__game" hidden={phase === "title"}>
          {phase !== "title" ? children : null}
        </div>
        <div ref={hudHost} className="arcade-shell__hud" />
        {showScanlines ? <div className="arcade-scanlines" data-testid="arcade-scanlines" /> : null}
        {(phase === "pause" || phase === "settings") && (
          <div className={phase === "settings" ? "arcade-settings" : "arcade-pause"} data-testid={phase === "settings" ? "arcade-settings" : "arcade-pause"}>
            <div className="arcade-card">
              {phase === "pause" ? (
                <>
                  <h2>Paused</h2>
                  <p>Esc or Start resumes.</p>
                  <div className="arcade-actions">
                    <button className="arcade-btn" type="button" onClick={() => setPhase("play")}>Resume</button>
                    <button className="arcade-btn arcade-btn--quiet" type="button" onClick={() => setPhase("settings")}>Settings</button>
                    <button className="arcade-btn arcade-btn--quiet" type="button" onClick={() => setPhase("title")}>Title</button>
                  </div>
                </>
              ) : (
                <>
                  <h2>Settings</h2>
                  <label>
                    Volume
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={record.volume}
                      onChange={(e) => {
                        const volume = Number(e.target.value);
                        saveArcadeRecord(gameId, { volume });
                        refresh();
                      }}
                    />
                  </label>
                  {lcdScanlines ? (
                    <label>
                      LCD scanlines
                      <input
                        type="checkbox"
                        checked={record.scanlines}
                        onChange={(e) => {
                          saveArcadeRecord(gameId, { scanlines: e.target.checked });
                          refresh();
                        }}
                      />
                    </label>
                  ) : null}
                  <label>
                    Pause key
                    <input
                      value={record.pauseKey}
                      onChange={(e) => {
                        saveArcadeRecord(gameId, { pauseKey: e.target.value || "Escape" });
                        refresh();
                      }}
                    />
                  </label>
                  {gestureRows.map(([gesture, action]) => (
                    <div className="arcade-bind-row" key={gesture}>
                      <span>{gesture}</span>
                      <select
                        value={action}
                        onChange={(e) => {
                          bindGesture(gameId, gesture, e.target.value);
                          setScheme(loadScheme(gameId).current);
                        }}
                      >
                        <option value="none">none</option>
                        <option value="confirm">confirm</option>
                        <option value="pause">pause</option>
                        <option value="action">action</option>
                        <option value="menu">menu</option>
                      </select>
                    </div>
                  ))}
                  <div className="arcade-actions">
                    <button className="arcade-btn" type="button" onClick={() => setPhase(record.plays ? "pause" : "title")}>Done</button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
