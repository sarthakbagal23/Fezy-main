"use client";

import { WORKSPACE_HEADER_NAME } from "@muse/shared";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "../ui/Button";
import { useWorkspace } from "../workspace/WorkspaceProvider";
import { BrandPanel } from "./BrandPanel";
import { CheckinSettings } from "./CheckinSettings";
import {
  BrandScene, BuildScene, CheckinScene, ConnectScene, DoneScene, NumbersScene, ReviewScene, WelcomeScene
} from "./TutorialScenes";
import "./tutorial.css";

/**
 * The animated tour after sign-in. It opens for anyone who hasn't finished it,
 * old accounts included, and tucks into a corner button while they try a step.
 */

export const OPEN_TUTORIAL_EVENT = "fezy:open-tutorial";

type Saved = { step: number; open: boolean; done: boolean };
type Connected = { github?: boolean; vercel?: boolean; supabase?: boolean };

const TITLES = [
  "Welcome to Fezy",
  "Tell Fezy what you’re making",
  "Connect your accounts",
  "Make your first page",
  "Look it over, then change it",
  "Ask for your numbers",
  "Let Fezy check in",
  "You’re all set"
];

export function Tutorial({ userKey }: { userKey: string }): JSX.Element | null {
  const router = useRouter();
  const reduce = useReducedMotion();
  const { activeWorkspaceId } = useWorkspace();
  const storageKey = `fezy:tutorial:v1:${userKey}`;
  const [saved, setSaved] = useState<Saved | null>(null);
  const [connected, setConnected] = useState<Connected>({});
  const [dir, setDir] = useState(1);
  const dialog = useRef<HTMLDialogElement>(null);

  const update = useCallback(
    (next: Saved) => {
      setSaved(next);
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Progress just won't be remembered.
      }
    },
    [storageKey]
  );

  useEffect(() => {
    let start: Saved = { step: 0, open: true, done: false };
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) start = JSON.parse(raw) as Saved;
    } catch {
      // Unreadable: start from the top.
    }
    setSaved(start);
    const reopen = () => update({ step: 0, open: true, done: false });
    window.addEventListener(OPEN_TUTORIAL_EVENT, reopen);
    return () => window.removeEventListener(OPEN_TUTORIAL_EVENT, reopen);
  }, [storageKey, update]);

  const open = Boolean(saved?.open && !saved.done);
  const step = Math.min(Math.max(saved?.step ?? 0, 0), TITLES.length - 1);
  const last = step === TITLES.length - 1;

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open && !node.open) node.showModal();
    if (!open && node.open) node.close();
  }, [open, saved]);

  useEffect(() => {
    if (!open || step !== 2) return;
    const headers: Record<string, string> = {};
    if (activeWorkspaceId) headers[WORKSPACE_HEADER_NAME] = activeWorkspaceId;
    fetch("/api/watching", { cache: "no-store", headers })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { connected?: Connected } | null) => setConnected(data?.connected ?? {}))
      .catch(() => undefined);
  }, [open, step, activeWorkspaceId]);

  const go = useCallback((next: number) => {
    setDir(next >= step ? 1 : -1);
    update({ step: next, open: true, done: false });
  }, [step, update]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      const el = event.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (event.key === "ArrowRight" && step < TITLES.length - 1) go(step + 1);
      if (event.key === "ArrowLeft" && step > 0) go(step - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, step, go]);

  if (!saved || saved.done) return null;

  /** Leave the tour to do the thing, keeping the place to come back to. */
  const tryIt = (path: string) => {
    update({ step: Math.min(step + 1, TITLES.length - 1), open: false, done: false });
    router.push(path);
  };
  const ask = (text: string) => tryIt(`/dashboard/agent?ask=${encodeURIComponent(text)}`);
  const finish = (path?: string) => {
    update({ step, open: false, done: true });
    if (path) router.push(path);
  };

  const scenes = [
    <WelcomeScene key="s0" />,
    <BrandScene key="s1" />,
    <ConnectScene key="s2" connected={connected} />,
    <BuildScene key="s3" />,
    <ReviewScene key="s4" />,
    <NumbersScene key="s5" />,
    <CheckinScene key="s6" />,
    <DoneScene key="s7" />
  ];

  const body = (
    <>
      {step === 0 ? (
        <>
          <p>Fezy is a marketing helper you chat with. In a couple of minutes you&rsquo;ll set it up and learn the whole loop:</p>
          <ol className="tutorial__loop">
            <li><strong>Build</strong> a page, carousel or reel.</li>
            <li><strong>Launch</strong> it after you&rsquo;ve looked it over.</li>
            <li><strong>Measure</strong> signups, views and clicks.</li>
            <li><strong>Learn</strong> what to try next.</li>
          </ol>
        </>
      ) : null}
      {step === 1 ? (
        <>
          <p>Save this once and new pages, carousels and videos start from it. Press Save, then Next.</p>
          <BrandPanel />
        </>
      ) : null}
      {step === 2 ? (
        <>
          <p>Each account unlocks one part. You can skip this and still preview things.</p>
          <ul className="tutorial__accounts">
            {([
              ["github", "GitHub", "keeps your site’s code"],
              ["vercel", "Vercel", "puts your site online"],
              ["supabase", "Supabase", "collects and counts signups"]
            ] as const).map(([key, name, what]) => (
              <li key={key}>
                <span><strong>{name}</strong> {what}</span>
                <span className={connected[key] ? "is-ok" : ""}>{connected[key] ? "Connected ✓" : "Not yet"}</span>
              </li>
            ))}
          </ul>
          <Button size="sm" type="button" variant="secondary" onClick={() => tryIt("/dashboard/settings")}>Connect in Settings</Button>
        </>
      ) : null}
      {step === 3 ? (
        <>
          <p>Say what you want the way you&rsquo;d text a friend. The button fills in the message; you edit it and press send. It uses one of your daily messages.</p>
          <Button size="sm" type="button" onClick={() => ask("Build me a landing page for my project")}>Try it in chat</Button>
        </>
      ) : null}
      {step === 4 ? (
        <>
          <p>Everything Fezy makes is saved in <strong>Drafts</strong>. Preview one, choose <strong>Edit in chat</strong>, and say what to change.</p>
          <p>A site only goes online when you say <strong>launch it</strong>. Carousels and videos are yours to download and post.</p>
          <Button size="sm" type="button" variant="secondary" onClick={() => tryIt("/dashboard/drafts")}>Open Drafts</Button>
        </>
      ) : null}
      {step === 5 ? (
        <>
          <p>Ask &ldquo;how many signups?&rdquo; any time. It&rsquo;s free and doesn&rsquo;t use your daily messages. Tagged links show which post brought people.</p>
          <Button size="sm" type="button" onClick={() => ask("how many signups?")}>Try it in chat</Button>
        </>
      ) : null}
      {step === 6 ? (
        <>
          <p>Once a week Fezy can send what changed and one thing to try. It&rsquo;s off unless you turn it on.</p>
          <CheckinSettings />
        </>
      ) : null}
      {step === 7 ? (
        <>
          <p>That&rsquo;s the loop: build, launch, measure, learn. You can replay this tour any time from Settings.</p>
        </>
      ) : null}
    </>
  );

  const slide = (d: number) => ({ opacity: 0, x: reduce ? 0 : d * 36 });

  return (
    <>
      {!open ? (
        <button className="tutorial-pill" type="button" onClick={() => go(step)}>
          Continue tutorial · {step + 1} of {TITLES.length}
        </button>
      ) : null}

      <dialog
        ref={dialog}
        className="tutorial"
        aria-labelledby="tutorial-title"
        onCancel={(event) => {
          event.preventDefault();
          update({ step, open: false, done: false });
        }}
      >
        {open ? (
          <div className="tutorial__grid">
            <div className="tutorial__stage" aria-hidden="true">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={step}
                  className="tutorial__scene"
                  initial={{ opacity: 0, scale: reduce ? 1 : 0.92 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: reduce ? 1 : 1.04 }}
                  transition={{ duration: 0.28 }}
                >
                  {scenes[step]}
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="tutorial__panel">
              <div className="tutorial__top">
                <span>Step {step + 1} of {TITLES.length}</span>
                <button type="button" onClick={() => finish()}>Skip tutorial</button>
              </div>
              <div className="tutorial__dots" role="tablist" aria-label="Tutorial steps">
                {TITLES.map((title, i) => (
                  <button
                    key={title}
                    type="button"
                    role="tab"
                    aria-selected={i === step}
                    aria-label={title}
                    className={i < step ? "is-past" : i === step ? "is-now" : ""}
                    onClick={() => go(i)}
                  />
                ))}
              </div>

              <AnimatePresence mode="wait" initial={false} custom={dir}>
                <motion.div
                  key={step}
                  className="tutorial__content"
                  custom={dir}
                  initial={slide(dir)}
                  animate={{ opacity: 1, x: 0 }}
                  exit={slide(-dir)}
                  transition={{ duration: 0.22 }}
                >
                  <h2 id="tutorial-title">{TITLES[step]}</h2>
                  <div className="tutorial__body">{body}</div>
                </motion.div>
              </AnimatePresence>

              <div className="tutorial__foot">
                <Button disabled={step === 0} size="sm" type="button" variant="secondary" onClick={() => go(step - 1)}>Back</Button>
                <Button size="sm" type="button" onClick={() => (last ? finish("/dashboard/agent") : go(step + 1))}>
                  {last ? "Start chatting" : "Next"}
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
