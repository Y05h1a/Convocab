"use client";
import { useEffect, useRef, useState } from "react";
import { BookOpen, MessageCircle, Plus, Send, Users, X } from "lucide-react";
import { api } from "@/lib/api-client";
import { demoSocial, type SocialState, type SocialMessage } from "@/lib/social";
import type { Library, Word } from "@/lib/types";
import { Dialog } from "./ui/dialog";
import { Button } from "./ui/button";

export function Social({
  cloud,
  identity,
  library,
  onSave,
  preview = false,
}: {
  cloud: boolean;
  identity: string;
  library: Library;
  onSave: (word: Word) => void;
  preview?: boolean;
}) {
  const [data, setData] = useState<SocialState | null>(null);
  const [active, setActive] = useState("");
  const [text, setText] = useState("");
  const [wordId, setWordId] = useState("");
  const [picker, setPicker] = useState(false);
  const [connect, setConnect] = useState(false);
  const [query, setQuery] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [bankId, setBankId] = useState(library.banks[0]?.id || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const key = `convocab-social-demo-v1:${identity}`;
  useEffect(() => {
    if (preview) {
      setData({
        me: {
          id: "preview",
          name: "Mandarin learner",
        },
        contacts: [],
        messages: [],
      });
      return;
    }
    let live = true;
    async function refresh() {
      try {
        let value: SocialState;
        if (cloud) value = await api<SocialState>("social");
        else {
          const raw = localStorage.getItem(key);
          value = raw ? JSON.parse(raw) : structuredClone(demoSocial);
          if (
            !value.me ||
            !Array.isArray(value.contacts) ||
            !Array.isArray(value.messages)
          )
            throw new Error("Local conversations could not be read.");
        }
        if (live) {
          setData(value);
          setActive((current) => current || value.contacts[0]?.id || "");
        }
      } catch (e) {
        if (live)
          setError(
            e instanceof Error ? e.message : "Could not load conversations.",
          );
      }
    }
    void refresh();
    const interval = cloud ? setInterval(refresh, 5000) : undefined;
    const sync = (event: StorageEvent) => {
      if (event.key === key) void refresh();
    };
    window.addEventListener("storage", sync);
    return () => {
      live = false;
      clearInterval(interval);
      window.removeEventListener("storage", sync);
    };
  }, [cloud, key, preview]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [active, data?.messages.length]);
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  function persist(next: SocialState) {
    if (!preview) localStorage.setItem(key, JSON.stringify(next));
    setData(next);
  }
  async function send() {
    if (!data || !active || (!text.trim() && !wordId)) return;
    await run(async () => {
      if (cloud && !preview) {
        await api("social", {
          action: "send",
          recipient: active,
          text,
          wordId: wordId || undefined,
        });
        setText("");
        setWordId("");
        setData(await api<SocialState>("social"));
      } else {
        const word = library.words.find((w) => w.id === wordId);
        persist({
          ...data,
          messages: [
            ...data.messages,
            {
              id: crypto.randomUUID(),
              sender: data.me.id,
              participants: [data.me.id, active],
              text: text.trim(),
              ...(word
                ? {
                    word: {
                      text: word.text,
                      pinyin: word.pinyin,
                      meaning: word.meaning,
                    },
                  }
                : {}),
              createdAt: new Date().toISOString(),
            },
          ],
        });
        setText("");
        setWordId("");
      }
    });
  }
  async function save(message: SocialMessage) {
    if (!message.word || !bankId) return;
    await run(async () => {
      const word =
        cloud && !preview
          ? await api<Word>("social", {
              action: "save",
              messageId: message.id,
              bankId,
            })
          : {
              ...message.word!,
              id: crypto.randomUUID(),
              bankId,
              context: "",
              lessonId: "",
              start: 0,
              createdAt: new Date().toISOString(),
            };
      onSave(word);
    });
  }
  const contact = data?.contacts.find((c) => c.id === active);
  const selected = library.words.find((w) => w.id === wordId);
  return (
    <section className="social-section" aria-label="Social">
      <div className="social-heading">
        <div>
          <span className="social-eyebrow">BETTER TOGETHER</span>
          <h1>
            A little conversation.
            <br />A whole new vocabulary.
          </h1>
          <p>Connect with fellow learners. Share words worth keeping.</p>
        </div>
        <div className="social-heading-icon">
          <Users size={38} />
        </div>
      </div>
      {!cloud && (
        <p className="social-demo">
          Local demo · Sample learners, with messages saved in this browser.
          Sign in with cloud storage to chat with real people.
        </p>
      )}
      {error && (
        <p role="alert" className="social-error">
          {error}
        </p>
      )}
      {!data ? (
        <p role="status">Opening conversations…</p>
      ) : (
        <div className="social-layout">
          <aside className="social-contacts">
            <div className="social-panel-title">
              <h2>Conversations</h2>
              {cloud && (
                <button
                  aria-label="New chat"
                  onClick={() => {
                    setError("");
                    setConnect(true);
                  }}
                >
                  <Plus size={19} />
                </button>
              )}
            </div>
            {data.contacts.length === 0 && (
              <div className="social-empty">
                <Users />
                <p>Your next conversation starts here.</p>
                <Button
                  onClick={() => {
                    setError("");
                    setConnect(true);
                  }}
                >
                  New chat
                </Button>
              </div>
            )}
            {data.contacts.map((c) => {
              const last = data.messages
                .filter((m) => m.participants.includes(c.id))
                .at(-1);
              return (
                <button
                  className={`social-contact ${active === c.id ? "selected" : ""}`}
                  key={c.id}
                  onClick={() => {
                    setActive(c.id);
                    setText("");
                    setWordId("");
                  }}
                  aria-pressed={active === c.id}
                >
                  <span className="social-avatar">
                    {c.name
                      .split(" ")
                      .map((n) => n[0])
                      .slice(0, 2)
                      .join("")}
                  </span>
                  <span>
                    <strong>{c.name}</strong>
                    <small>
                      {last?.word
                        ? `Shared a word · ${last.word.text}`
                        : last?.text || "Say hello in Mandarin"}
                    </small>
                  </span>
                </button>
              );
            })}
            <div className="social-tip">
              <BookOpen size={20} />
              <strong>Words travel further together.</strong>
              <p>
                Send a word from your bank to give your next conversation a
                starting point.
              </p>
            </div>
          </aside>
          <div className="social-chat">
            {contact ? (
              <>
                <header className="social-chat-header">
                  <span className="social-avatar">{contact.name[0]}</span>
                  <div>
                    <h2>{contact.name}</h2>
                    <small>
                      {cloud
                        ? "Private conversation · updates every 5 seconds"
                        : "Sample conversation"}
                    </small>
                  </div>
                </header>
                <div
                  className="social-messages"
                  role="log"
                  aria-label="Messages"
                  aria-live="polite"
                >
                  <p className="social-chat-note">
                    A shared word can start something good.
                  </p>
                  {data.messages
                    .filter((m) => m.participants.includes(active))
                    .map((m) => (
                      <div
                        key={m.id}
                        className={`social-message ${m.sender === data.me.id ? "outgoing" : "incoming"}`}
                      >
                        <span className="social-sender">
                          {m.sender === data.me.id ? "You" : contact.name}
                        </span>
                        {m.text && <p className="social-bubble">{m.text}</p>}
                        {m.word && (
                          <article className="social-word">
                            <span className="social-eyebrow">
                              <BookOpen size={13} /> SHARED WORD
                            </span>
                            <h3>{m.word.text}</h3>
                            <p className="social-pinyin">{m.word.pinyin}</p>
                            <p>{m.word.meaning}</p>
                            <Button
                              variant="outline"
                              disabled={
                                busy ||
                                !bankId ||
                                library.words.some(
                                  (w) =>
                                    w.bankId === bankId &&
                                    w.text === m.word!.text &&
                                    w.meaning === m.word!.meaning,
                                )
                              }
                              onClick={() => save(m)}
                            >
                              {library.words.some(
                                (w) =>
                                  w.bankId === bankId &&
                                  w.text === m.word!.text &&
                                  w.meaning === m.word!.meaning,
                              )
                                ? "Saved to word bank"
                                : "Save to word bank"}
                            </Button>
                          </article>
                        )}
                        <time>
                          {new Date(m.createdAt).toLocaleTimeString([], {
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                        </time>
                      </div>
                    ))}
                  <div ref={end} />
                </div>
                <form
                  className="social-composer"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void send();
                  }}
                >
                  {selected && (
                    <div className="social-attachment">
                      <BookOpen size={16} /> {selected.text} ·{" "}
                      {selected.meaning}
                      <button
                        type="button"
                        aria-label="Remove attached word"
                        onClick={() => setWordId("")}
                      >
                        <X size={16} />
                      </button>
                    </div>
                  )}
                  <label className="sr-only" htmlFor="social-message">
                    Message
                  </label>
                  <textarea
                    id="social-message"
                    placeholder="Say hello, ask a question, share a discovery…"
                    maxLength={2000}
                    rows={2}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                  />
                  <div className="social-composer-actions">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setPicker(true)}
                    >
                      <BookOpen size={16} /> Share a word
                    </Button>
                    <Button
                      type="submit"
                      disabled={busy || (!text.trim() && !selected)}
                    >
                      <Send size={16} /> Send
                    </Button>
                  </div>
                </form>
              </>
            ) : (
              <div className="social-empty">
                <MessageCircle size={40} />
                <h2>Make room for a conversation</h2>
                <p>New chat to start sharing.</p>
              </div>
            )}
          </div>
        </div>
      )}
      <div className="social-save-setting">
        <label htmlFor="social-bank">Save received words to</label>
        <select
          id="social-bank"
          value={bankId}
          onChange={(e) => setBankId(e.target.value)}
        >
          {library.banks.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        {!library.banks.length && (
          <p>Create a word bank first to save received words.</p>
        )}
      </div>
      <Dialog
        open={picker}
        onOpenChange={setPicker}
        title="Share a word"
        description="Choose from your word bank. Only the word, pronunciation, and meaning are shared."
      >
        <input
          aria-label="Search your words"
          placeholder="Search your words…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="social-word-picker">
          {library.words
            .filter((w) =>
              `${w.text} ${w.pinyin} ${w.meaning}`
                .toLowerCase()
                .includes(query.toLowerCase()),
            )
            .map((w) => (
              <button
                key={w.id}
                onClick={() => {
                  setWordId(w.id);
                  setPicker(false);
                }}
              >
                <strong>{w.text}</strong>
                <span>{w.pinyin}</span>
                <small>{w.meaning}</small>
              </button>
            ))}
          {!library.words.length && (
            <p>
              Your word bank is empty. Save the shared word in this
              conversation, or collect words in Learn first.
            </p>
          )}
          {library.words.length > 0 &&
            !library.words.some((w) =>
              `${w.text} ${w.pinyin} ${w.meaning}`
                .toLowerCase()
                .includes(query.toLowerCase()),
            ) && <p>No matching words.</p>}
        </div>
      </Dialog>
      <Dialog
        open={connect}
        onOpenChange={setConnect}
        title="New chat"
        description="Enter someone’s username or full email address to start a private conversation."
      >
        <form
          className="social-connect"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              let contactId: string;
              if (preview || !cloud) {
                const value = identifier.trim().replace(/^@/, "").toLowerCase();
                const sample =
                  value === "mei" || value === "mei@example.com"
                    ? demoSocial.contacts[0]
                    : value === "alex" || value === "alex@example.com"
                      ? demoSocial.contacts[1]
                      : null;
                if (!sample)
                  throw new Error(
                    "No sample user found. Try @mei or mei@example.com in this local preview.",
                  );
                contactId = sample.id;
                if (data)
                  persist({
                    ...data,
                    contacts: data.contacts.some((c) => c.id === sample.id)
                      ? data.contacts
                      : [...data.contacts, sample],
                  });
              } else {
                const result = await api<{ contactId: string }>("social", {
                  action: "connect",
                  identifier,
                });
                contactId = result.contactId;
                setData(await api<SocialState>("social"));
              }
              setActive(contactId);
              setText("");
              setWordId("");
              setConnect(false);
              setIdentifier("");
            });
          }}
        >
          <label>
            Username or email
            <input
              required
              maxLength={254}
              autoComplete="off"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="@username or name@example.com"
            />
          </label>
          {(preview || !cloud) && (
            <p className="muted">
              Local preview: try @mei or mei@example.com. No real users are
              contacted.
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          <Button disabled={busy || !identifier.trim()} type="submit">
            Start chat
          </Button>
        </form>
      </Dialog>
    </section>
  );
}
