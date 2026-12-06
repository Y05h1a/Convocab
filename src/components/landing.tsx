"use client";
import { useEffect } from "react";
import {
  AudioLines,
  BookOpen,
  Captions,
  Check,
  Headphones,
  Play,
  Sparkles,
} from "lucide-react";
import { StartLearning } from "./start-learning";
import { AccountControl } from "./account-control";

export function Landing({ auth }: { auth: boolean }) {
  useEffect(() => {
    document.documentElement.dataset.theme = "studio";
  }, []);
  return (
    <div className="landing">
      <header className="landing-nav">
        <a className="brand" href="/" aria-label="Convocab home">
          <span className="brand-mark">文</span>convocab
          <span className="brand-dot">.</span>
        </a>
        <AccountControl enabled={auth} />
      </header>
      <main>
        <section className="landing-hero">
          <div className="landing-intro">
            <p className="landing-kicker">
              <span /> MANDARIN, IN CONTEXT
            </p>
            <h1>
              The words you hear.
              <br />
              <em>The words you keep.</em>
            </h1>
            <p className="landing-description">
              Learn Mandarin through videos and recordings you care about.
              Follow the transcript, understand a phrase, and make it part of
              your vocabulary.
            </p>
            <StartLearning auth={auth} className="landing-cta" />
            <span className="landing-caption">
              Your content. Your pace. Your vocabulary.
            </span>
            <small className="landing-demo-note">
              Demo · Contextual translations and audio uploads have limited
              allowances. Account places are limited. Guests are welcome.
            </small>
          </div>
          <div
            className="landing-preview"
            aria-label="Illustration: select a phrase from a Mandarin transcript and save its meaning"
          >
            <div className="preview-top">
              <span>
                <span className="preview-dot" /> LISTENING STUDIO
              </span>
              <Headphones size={17} />
            </div>
            <div className="preview-scene">
              <span className="scene-orbit" />
              <span className="scene-character">聊</span>
              <span className="scene-play">
                <Play fill="currentColor" size={25} />
              </span>
              <span className="scene-caption">
                A conversation worth keeping
              </span>
            </div>
            <div className="preview-transcript">
              <span className="preview-time">00:12</span>
              <p>
                <ruby>
                  我們<rt>wǒ men</rt>
                </ruby>{" "}
                <mark>
                  <ruby>
                    慢慢來<rt>màn màn lái</rt>
                  </ruby>
                </mark>
                <ruby>
                  吧<rt>ba</rt>
                </ruby>
                。
              </p>
              <span className="preview-time">00:16</span>
              <p className="preview-faded">
                <ruby>
                  每天<rt>měi tiān</rt>
                </ruby>{" "}
                <ruby>
                  進步<rt>jìn bù</rt>
                </ruby>{" "}
                <ruby>
                  一點點<rt>yì diǎn diǎn</rt>
                </ruby>
                。
              </p>
            </div>
            <div className="preview-word">
              <div>
                <span className="landing-kicker">A PHRASE TO KEEP</span>
                <strong>
                  慢慢來 <small>Take your time</small>
                </strong>
              </div>
              <span className="preview-saved">
                <Check size={14} /> Saved
              </span>
            </div>
            <span className="preview-example">Illustrative preview</span>
          </div>
        </section>
        <section
          className="landing-features"
          id="how-it-works"
          aria-labelledby="landing-features-title"
        >
          <div className="landing-section-heading">
            <h2 id="landing-features-title">From listening to remembering.</h2>
            <p>Three simple steps, built around real language.</p>
          </div>
          <div className="landing-feature-grid">
            <article>
              <div className="feature-art art-listen" aria-hidden="true">
                <span>
                  <Play fill="currentColor" />
                </span>
                <i />
                <AudioLines size={48} />
              </div>
              <span className="feature-number">01 / LISTEN</span>
              <h3>Bring the conversation.</h3>
              <p>
                Import a YouTube video with Chinese captions, or transcribe your
                own Mandarin recording.
              </p>
            </article>
            <article>
              <div className="feature-art art-select" aria-hidden="true">
                <Captions size={27} />
                <span>
                  <ruby>
                    你好<rt>nǐ hǎo</rt>
                  </ruby>
                </span>
                <small>Hello</small>
              </div>
              <span className="feature-number">02 / UNDERSTAND</span>
              <h3>Keep what catches your ear.</h3>
              <p>
                Select words or whole phrases. See pinyin and a contextual
                translation, then save them to a word bank.
              </p>
            </article>
            <article>
              <div className="feature-art art-review" aria-hidden="true">
                <span className="mini-card card-back" />
                <span className="mini-card">
                  <BookOpen size={26} />
                  <Sparkles size={15} />
                </span>
              </div>
              <span className="feature-number">03 / PRACTICE</span>
              <h3>Make the words familiar.</h3>
              <p>
                Review with flashcards and create short lessons using the
                vocabulary you have collected.
              </p>
            </article>
          </div>
        </section>
        <section
          id="about"
          className="landing-about"
          aria-labelledby="about-title"
        >
          <h2 id="about-title">A little about Convocab.</h2>
          <p>
            Bring a captioned Mandarin video or a short recording. Follow along,
            select a phrase to understand it, then save and practice the words
            you want to remember.
          </p>
          <p>
            This is a demo. Gemini translates phrases in context and creates
            practice lessons; AssemblyAI transcribes audio, and Supadata can
            help retrieve captions. Translations, generated lessons and uploads
            have personal and shared limits. If an allowance runs out, you can
            keep reviewing saved material.
          </p>
        </section>
      </main>
      <footer className="landing-footer">
        <span>
          convocab. <span>Built around the language you hear.</span>
        </span>
      </footer>
    </div>
  );
}

