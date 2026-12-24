import Image from "next/image";
import {
  Bookmark,
  Camera,
  ChevronRight,
  Heart,
  Maximize2,
  MessageCircle,
  MoreHorizontal,
  Music2,
  Play,
  Scissors,
  Send,
  Sparkles,
} from "lucide-react";

/**
 * The pictures for "What Fezy makes". Each one is a piece of believable
 * product UI with real copy and a floating note from Fezy layered on top.
 *
 * Everything is sized in em: the panel sets its font-size from its own width
 * (container units), so the whole scene scales as one piece.
 */

/* ── shared bits ─────────────────────────────────────────────────────────── */

function Candle({ label = "Cedar & Smoke" }: { label?: string }): JSX.Element {
  return (
    <span className="fa-candle">
      <span className="fa-candle__glow" />
      <span className="fa-candle__flame" />
      <span className="fa-candle__wick" />
      <span className="fa-candle__jar">
        <span className="fa-candle__wax" />
        <span className="fa-candle__label">
          <b>Ember &amp; Oak</b>
          <i>{label}</i>
        </span>
      </span>
    </span>
  );
}

function FezyNote({ children, className = "" }: { children: React.ReactNode; className?: string }): JSX.Element {
  return (
    <div className={`fa-note ${className}`}>
      <span className="fa-note__avatar">
        <Image src="/fezynormal.png" alt="" width={40} height={38} />
      </span>
      <span className="fa-note__body">
        <b>Fezy</b>
        <span>{children}</span>
      </span>
    </div>
  );
}

/* ── Launch videos ───────────────────────────────────────────────────────── */

const CHAPTERS = [
  { label: "Hook", tone: "linear-gradient(135deg,#3a2318,#a8572c)", w: 14 },
  { label: "Our story", tone: "linear-gradient(135deg,#6a3a26,#e0a370)", w: 30 },
  { label: "The candles", tone: "linear-gradient(135deg,#1c120e,#5a3424)", w: 34 },
  { label: "Friday 8 PM", tone: "linear-gradient(135deg,#8b4a2b,#f3d2a8)", w: 22 },
];

export function LaunchVideoArt(): JSX.Element {
  return (
    <div className="fa-scene fa-scene--launch">
      <div className="fa-player">
        <div className="fa-player__video">
          <span className="fa-reel__bokeh" />
          <span className="fa-player__candle"><Candle /></span>
          <span className="fa-reel__word fa-reel__word--1">Meet Ember &amp; Oak.</span>
          <span className="fa-reel__word fa-reel__word--2">Hand-poured.</span>
          <span className="fa-reel__word fa-reel__word--3">Friday, 8 PM</span>
        </div>

        <div className="fa-player__controls">
          <Play size="1em" strokeWidth={0} fill="currentColor" />
          <span className="fa-player__bar"><i /></span>
          <span className="fa-player__time">0:14 / 0:45</span>
          <Maximize2 size="0.95em" strokeWidth={2.2} />
        </div>
      </div>

      <div className="fa-chapters">
        {CHAPTERS.map((c) => (
          <span key={c.label} style={{ flexGrow: c.w, background: c.tone }}>{c.label}</span>
        ))}
      </div>

      <div className="fa-toast fa-toast--launch fa-pop">
        <span className="fa-toast__dot" />
        <span>
          <b>Rendered</b>
          <span>launch-video.mp4 · 1080p · 0:45</span>
        </span>
      </div>

      <FezyNote className="fa-pop fa-pop--late fa-note--launch">
        Opened on the pour. The date lands right on the beat 🎬
      </FezyNote>
    </div>
  );
}

/* ── Carousels ───────────────────────────────────────────────────────────── */

const SLIDES = [
  { n: "01", title: "Layer your lighting", body: "Three low lamps beat one bright ceiling light. Every time." },
  { n: "02", title: "One scent per room", body: "Cedar in the living room, linen by the bed. Don't mix." },
];

export function CarouselArt(): JSX.Element {
  return (
    <div className="fa-scene fa-scene--carousel">
      <div className="fa-post">
        <div className="fa-post__head">
          <span className="fa-post__avatar"><span>E&amp;O</span></span>
          <span className="fa-post__who">
            <b>emberandoak</b>
            <span>Portland, Oregon</span>
          </span>
          <MoreHorizontal size="1.1em" />
        </div>

        <div className="fa-post__media">
          <div className="fa-post__track">
            <div className="fa-slide fa-slide--cover">
              <span className="fa-slide__count">1/5</span>
              <span className="fa-slide__kicker">Ember &amp; Oak</span>
              <span className="fa-slide__title">5 ways to make your place feel cozy</span>
              <span className="fa-slide__swipe">Swipe <ChevronRight size="1em" strokeWidth={2.4} /></span>
            </div>
            {SLIDES.map((s, i) => (
              <div className={`fa-slide fa-slide--${i + 2}`} key={s.n}>
                <span className="fa-slide__count">{i + 2}/5</span>
                <span className="fa-slide__n">{s.n}</span>
                <span className="fa-slide__h">{s.title}</span>
                <span className="fa-slide__body">{s.body}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="fa-post__actions">
          <Heart size="1.15em" strokeWidth={2} />
          <MessageCircle size="1.15em" strokeWidth={2} />
          <Send size="1.1em" strokeWidth={2} />
          <span className="fa-post__dots"><i /><i /><i /><i /><i /></span>
          <Bookmark size="1.15em" strokeWidth={2} />
        </div>
        <p className="fa-post__likes">1,284 likes</p>
        <p className="fa-post__caption">
          <b>emberandoak</b> Five tiny changes, one cozy weekend 🕯️
        </p>
      </div>

      <div className="fa-strip fa-pop">
        <span className="fa-strip__label">Slides · 5</span>
        <span className="fa-strip__thumb fa-strip__thumb--cover is-on"><i>5 ways to make your place feel cozy</i></span>
        <span className="fa-strip__thumb fa-strip__thumb--2"><b>01</b><i>Layer your lighting</i></span>
        <span className="fa-strip__thumb fa-strip__thumb--3"><b>02</b><i>One scent per room</i></span>
        <span className="fa-strip__thumb fa-strip__thumb--2"><b>03</b><i>Soft throws</i></span>
      </div>

      <FezyNote className="fa-pop fa-pop--late fa-note--carousel">
        Rewrote the hook. Punchier now 👀
      </FezyNote>
    </div>
  );
}

/* ── Reels ───────────────────────────────────────────────────────────────── */

const WAVE = [4, 7, 5, 9, 12, 8, 6, 10, 14, 11, 7, 5, 9, 13, 10, 6, 4, 8, 12, 9, 6, 10, 7, 5];

export function ReelArt(): JSX.Element {
  return (
    <div className="fa-scene fa-scene--reel">
      <div className="fa-reel">
        <div className="fa-reel__video">
          <span className="fa-reel__bokeh" />
          <span className="fa-reel__candle"><Candle label="Fig Leaf" /></span>
          <span className="fa-reel__word fa-reel__word--1">Friday.</span>
          <span className="fa-reel__word fa-reel__word--2">8 PM.</span>
          <span className="fa-reel__word fa-reel__word--3">Ember &amp; Oak</span>
        </div>

        <div className="fa-reel__top">
          <b>Reels</b>
          <Camera size="1.1em" strokeWidth={2} />
        </div>

        <div className="fa-reel__rail">
          <span><Heart size="1.35em" strokeWidth={2} fill="#ff3b5c" color="#ff3b5c" />2.4K</span>
          <span><MessageCircle size="1.35em" strokeWidth={2} />86</span>
          <span><Send size="1.3em" strokeWidth={2} />312</span>
          <span><MoreHorizontal size="1.3em" /></span>
          <span className="fa-reel__disc" />
        </div>

        <div className="fa-reel__meta">
          <span className="fa-reel__who">
            <span className="fa-post__avatar fa-post__avatar--sm"><span>E&amp;O</span></span>
            <b>emberandoak</b>
            <span className="fa-reel__follow">Follow</span>
          </span>
          <span className="fa-reel__caption">Friday, 8 PM. Doors open 🕯️</span>
          <span className="fa-reel__audio"><Music2 size="0.9em" /> emberandoak · Original audio</span>
        </div>

        <span className="fa-reel__progress"><i /></span>
      </div>

      <div className="fa-editor fa-pop">
        <div className="fa-editor__head">
          <b>Launch reel</b>
          <span className="fa-editor__len">0:12</span>
        </div>
        <div className="fa-editor__clips">
          <span style={{ background: "linear-gradient(135deg,#3a2318,#a8572c)" }}>Hook</span>
          <span style={{ background: "linear-gradient(135deg,#6a3a26,#e0a370)" }}>Product</span>
          <span style={{ background: "linear-gradient(135deg,#1c120e,#5a3424)" }}>Date</span>
          <span style={{ background: "linear-gradient(135deg,#8b4a2b,#f3d2a8)" }}>Logo</span>
        </div>
        <div className="fa-editor__wave">
          {WAVE.map((h, i) => (
            <i key={i} style={{ height: `${h / 14}em` }} />
          ))}
          <span className="fa-editor__playhead" />
        </div>
        <div className="fa-editor__rows">
          <span><span>Length</span><b>12s <s>18s</s></b></span>
          <span><span>Music</span><b>Warm lo-fi</b></span>
          <span><span>Format</span><b>9:16 · 1080p</b></span>
        </div>
      </div>

      <FezyNote className="fa-pop fa-pop--late fa-note--reel">
        Trimmed to 12s. Logo lands on the beat
      </FezyNote>
    </div>
  );
}

/* ── Viral AI Animated Reel ──────────────────────────────────────────────── */

const VIRAL_THEMES = [
  { id: "town", name: "Town", opener: "\u201cIn this town\u2026\u201d" },
  { id: "stickman", name: "Stickman", opener: "\u201cIn this world\u2026\u201d" },
  { id: "collage", name: "Collage", opener: "\u201cHere\u2019s the thing\u2026\u201d" },
  { id: "pixel", name: "Pixel", opener: "\u201cIn this game\u2026\u201d" },
  { id: "chalk", name: "Chalk", opener: "\u201cPicture this\u2026\u201d" },
  { id: "riso", name: "Riso", opener: "\u201cWord on the street\u2026\u201d" },
];

export function ViralReelArt(): JSX.Element {
  return (
    <div className="fa-scene fa-scene--viral">
      <div className="fa-viral__phone">
        <div className="fa-viral__sky">
          <span className="fa-viral__stars" />
          <span className="fa-viral__moon" />
          <span className="fa-viral__hill" />
          <span className="fa-viral__bld fa-viral__bld--1"><i /><i /><i /><i /></span>
          <span className="fa-viral__bld fa-viral__bld--2"><i /><i /><i /><i /></span>
          <span className="fa-viral__bld fa-viral__bld--3 fa-viral__bld--dim"><i /><i /><i /></span>
          <span className="fa-viral__bld fa-viral__bld--4"><i /><i /><i /><i /></span>
          <span className="fa-viral__bld fa-viral__bld--5 fa-viral__bld--dim"><i /><i /><i /></span>
          <span className="fa-viral__shade" />
        </div>

        <div className="fa-viral__top">
          <b>Reels</b>
          <Camera size="1.1em" strokeWidth={2} />
        </div>

        <div className="fa-viral__story">
          <span className="fa-viral__opener">In this town…</span>
          <span className="fa-viral__cap">Every shop</span>
          <span className="fa-viral__cap">closes at six.</span>
          <span className="fa-viral__cap fa-viral__cap--hook">Except one.</span>
        </div>

        <div className="fa-viral__rail">
          <span><Heart size="1.3em" strokeWidth={2} fill="#ff3b5c" color="#ff3b5c" />12.4K</span>
          <span><MessageCircle size="1.3em" strokeWidth={2} />486</span>
          <span><Send size="1.25em" strokeWidth={2} />1.2K</span>
        </div>

        <div className="fa-viral__meta">
          <span className="fa-reel__who">
            <span className="fa-post__avatar fa-post__avatar--sm"><span>E&amp;O</span></span>
            <b>emberandoak</b>
            <span className="fa-reel__follow">Follow</span>
          </span>
          <span className="fa-viral__caption">Never closes at six 🕯️</span>
        </div>

        <span className="fa-viral__progress"><i /></span>
      </div>

      <div className="fa-viral__themes fa-pop">
        <div className="fa-viral__themes-head">
          <span className="fa-viral__themes-title">
            <Sparkles size="0.95em" strokeWidth={2.2} />
            Viral AI Animated Reel
          </span>
          <span className="fa-viral__themes-count">Main + 5 alt</span>
        </div>
        <div className="fa-viral__themes-list">
          {VIRAL_THEMES.map((theme) => (
            <span
              key={theme.id}
              className={`fa-viral__theme${theme.id === "town" ? " is-on" : " is-alt"}`}
            >
              <i className={`fa-viral__swatch fa-viral__swatch--${theme.id}`} />
              <span className="fa-viral__theme-text">
                <b>{theme.name}</b>
                <em>{theme.opener}</em>
              </span>
              {theme.id === "town" ? <span className="fa-viral__picked">Picked</span> : null}
            </span>
          ))}
        </div>
      </div>

      <div className="fa-viral__beats fa-pop fa-pop--late">
        <span className="fa-viral__beats-label">Story beats</span>
        <div className="fa-viral__beats-row">
          <span><i>1</i>Hook</span>
          <span><i>2</i>Turn</span>
          <span><i>3</i>Proof</span>
          <span><i>4</i>CTA</span>
        </div>
      </div>

      <FezyNote className="fa-pop fa-pop--late fa-note--viral">
        &ldquo;Something people would watch&rdquo; → picked the town look 🔥
      </FezyNote>
    </div>
  );
}

/* ── Clipping ────────────────────────────────────────────────────────────── */

const CLIPS = [
  { title: "The first pour", at: "1:38:12", len: "0:28", dest: "TikTok", time: "2m", tone: "linear-gradient(135deg,#6a3a26,#e0a370)" },
  { title: "\u201cwhy soy, not paraffin\u201d", at: "1:21:40", len: "0:41", dest: "Shorts", time: "18m", tone: "linear-gradient(135deg,#1c120e,#a8572c)" },
  { title: "Chat names the new scent", at: "0:57:03", len: "0:33", dest: "Reels", time: "42m", tone: "linear-gradient(135deg,#8b4a2b,#f3d2a8)" },
];

export function ClipArt(): JSX.Element {
  return (
    <div className="fa-scene fa-scene--clips">
      <div className="fa-dash">
        <div className="fa-dash__head">
          <b>Stream clips</b>
          <span className="fa-dash__live"><i />Watching</span>
          <span className="fa-dash__url">twitch.tv/emberandoak</span>
        </div>

        <div className="fa-stream">
          <span className="fa-reel__bokeh" />
          <span className="fa-stream__candle"><Candle label="Fig Leaf" /></span>
          <span className="fa-stream__live">LIVE</span>
          <span className="fa-stream__viewers">1.2K watching</span>
          <span className="fa-stream__clock">1:42:08</span>
        </div>

        <p className="fa-dash__sub">Clips so far</p>
        <ul className="fa-dash__list">
          {CLIPS.map((c) => (
            <li key={c.at}>
              <span className="fa-clipthumb" style={{ background: c.tone }}>
                <Scissors size="1em" strokeWidth={2.2} />
                <i>{c.len}</i>
              </span>
              <span className="fa-dash__who">
                <b>{c.title}</b>
                <span>at {c.at}</span>
              </span>
              <span className="fa-dash__src">{c.dest}</span>
              <span className="fa-dash__time">{c.time}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="fa-notif fa-notif--clips fa-pop fa-pop--late">
        <span className="fa-notif__icon">
          <Image src="/fezynormal.png" alt="" width={40} height={38} />
        </span>
        <span className="fa-notif__body">
          <span className="fa-notif__top"><b>Fezy</b><span>now</span></span>
          <b>Chat just lost it at 1:38 ✂️</b>
          <span>Clipped it and cut a vertical for TikTok.</span>
        </span>
      </div>
    </div>
  );
}
