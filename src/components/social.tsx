"use client";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { BookOpen, Plus, Send, X } from "lucide-react";
import { api } from "@/lib/api-client";
import {
  matchesSocialWord,
  chatFillers,
  composeVocabulary,
  relationId,
  type SocialState,
  type SocialMessage,
  type SocialRequest,
  type RequestKind,
  type VocabularyToken,
} from "@/lib/social";
import type { Library, Word } from "@/lib/types";
import { Dialog } from "./ui/dialog";
import { Button } from "./ui/button";

const samplePeers = [
  { id: "mei", name: "Mei Chen" },
  { id: "alex", name: "Alex Rivera" },
];
function previewState(identity: string): SocialState {
  return {
    me: { id: identity, name: "You" },
    contacts: [samplePeers[0]],
    friends: [],
    requests: [
      {
        id: relationId(identity, "alex"),
        kind: "chat",
        from: "alex",
        status: "pending",
        peer: samplePeers[1],
      },
      {
        id: relationId(identity, "alex"),
        kind: "friend",
        from: "alex",
        status: "pending",
        peer: samplePeers[1],
      },
    ],
    messages: [
      {
        id: "sample-word",
        sender: "mei",
        participants: [identity, "mei"],
        text: "你好！",
        word: { text: "烏龍茶", pinyin: "wū lóng chá", meaning: "Oolong tea" },
        createdAt: new Date().toISOString(),
      },
    ],
  };
}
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
  const [mode, setMode] = useState<"manual" | "vocabulary">("manual");
  const [tokens, setTokens] = useState<VocabularyToken[]>([]);
  const [wordId, setWordId] = useState("");
  const [picker, setPicker] = useState(false);
  const [requestKind, setRequestKind] = useState<RequestKind | null>(null);
  const [query, setQuery] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [bankId, setBankId] = useState(library.banks[0]?.id || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const lock = useRef(false);
  const epoch = useRef(0);
  const end = useRef<HTMLDivElement>(null);
  const currentBank = library.banks.some((b) => b.id === bankId)
    ? bankId
    : library.banks[0]?.id || "";
  useEffect(() => {
    if (preview) {
      setData(previewState(identity));
      setActive("mei");
      return;
    }
    if (!cloud) return;
    let live = true;
    let loading = false;
    async function refresh() {
      if (lock.current || loading) return;
      loading = true;
      const version = epoch.current;
      try {
        const value = await api<SocialState>("social");
        if (live && version === epoch.current) {
          setData(value);
          setActive((current) => current || value.contacts[0]?.id || "");
        }
      } catch (e) {
        if (live && version === epoch.current)
          setError(
            e instanceof Error ? e.message : "Could not load conversations.",
          );
      } finally {
        loading = false;
      }
    }
    void refresh();
    const interval = setInterval(refresh, 5000);
    return () => {
      live = false;
      clearInterval(interval);
    };
  }, [cloud, identity, preview]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [active, data?.messages.length]);
  async function run(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    epoch.current++;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const contact = data?.contacts.find((c) => c.id === active);
  const selected = library.words.find((w) => w.id === wordId);
  const wordMap = useMemo(
    () => new Map(library.words.map((word) => [word.id, word])),
    [library.words],
  );
  const filteredWords = useMemo(
    () => library.words.filter((w) => matchesSocialWord(w, query)).slice(0, 40),
    [library.words, query],
  );
  const canSend =
    !!contact &&
    !busy &&
    (mode === "manual"
      ? !!(text.trim() || selected)
      : tokens.some((t) => t.kind === "word"));
  function chooseChat(id: string) {
    setActive(id);
    setText("");
    setTokens([]);
    setWordId("");
    setError("");
  }
  function openRequest(kind: RequestKind, value = "") {
    setIdentifier(value);
    setRequestKind(kind);
    setError("");
  }
  async function openFriendChat(peer: SocialState["friends"][number]) {
    if (!data) return;
    if (data.contacts.some((contact) => contact.id === peer.id)) {
      chooseChat(peer.id);
      return;
    }
    await run(async () => {
      if (preview) {
        setData((current) =>
          current
            ? {
                ...current,
                contacts: [...current.contacts, peer],
                requests: current.requests.filter(
                  (request) =>
                    request.peer.id !== peer.id || request.kind !== "chat",
                ),
              }
            : current,
        );
      } else {
        await api("social", { action: "open-chat", recipient: peer.id });
        setData(await api<SocialState>("social"));
      }
      chooseChat(peer.id);
    });
  }
  async function send() {
    if (!data || !canSend || lock.current) return;
    await run(async () => {
      const content =
        mode === "vocabulary"
          ? composeVocabulary(tokens, library.words)
          : text.trim();
      if (content.length > 2000)
        throw new Error("Messages must be 2,000 characters or fewer.");
      if (!preview) {
        await api("social", {
          action: "send",
          recipient: active,
          mode,
          text: mode === "manual" ? text : "",
          wordId: mode === "manual" ? wordId || undefined : undefined,
          tokens: mode === "vocabulary" ? tokens : undefined,
        });
        setText("");
        setTokens([]);
        setWordId("");
        setData(await api<SocialState>("social"));
      } else {
        const message: SocialMessage = {
          id: crypto.randomUUID(),
          sender: data.me.id,
          participants: [data.me.id, active],
          text: content,
          mode,
          createdAt: new Date().toISOString(),
          ...(mode === "manual" && selected
            ? {
                word: {
                  text: selected.text,
                  pinyin: selected.pinyin,
                  meaning: selected.meaning,
                },
              }
            : {}),
        };
        setData((current) =>
          current
            ? { ...current, messages: [...current.messages, message] }
            : current,
        );
        setText("");
        setTokens([]);
        setWordId("");
      }
    });
  }
  function enterToSend(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter confirms characters while a Chinese input method is composing.
    if (
      event.key !== "Enter" ||
      event.nativeEvent.isComposing ||
      event.nativeEvent.keyCode === 229
    )
      return;
    if (event.shiftKey) {
      if (mode === "vocabulary") {
        event.preventDefault();
        if (tokens.length < 100)
          setTokens((current) => [
            ...current,
            { kind: "filler", id: "newline" },
          ]);
      }
      return;
    }
    event.preventDefault();
    if (!event.repeat) void send();
  }
  async function respond(request: SocialRequest, accept: boolean) {
    await run(async () => {
      if (preview)
        setData((current) =>
          current
            ? {
                ...current,
                requests: current.requests.map((r) =>
                  r.id === request.id && r.kind === request.kind
                    ? { ...r, status: accept ? "accepted" : "declined" }
                    : r,
                ),
                contacts:
                  accept &&
                  request.kind === "chat" &&
                  !current.contacts.some((c) => c.id === request.peer.id)
                    ? [...current.contacts, request.peer]
                    : current.contacts,
                friends:
                  accept &&
                  request.kind === "friend" &&
                  !current.friends.some((c) => c.id === request.peer.id)
                    ? [...current.friends, request.peer]
                    : current.friends,
              }
            : current,
        );
      else {
        await api("social", {
          action: "respond",
          requestId: request.id,
          kind: request.kind,
          accept,
        });
        setData(await api<SocialState>("social"));
      }
      if (accept && request.kind === "chat") chooseChat(request.peer.id);
      setNotice(accept ? "Request accepted." : "Request declined.");
    });
  }
  async function requestConnection() {
    if (!requestKind || !data) return;
    await run(async () => {
      if (preview) {
        const value = identifier.trim().replace(/^@/, "").toLowerCase();
        const peer = samplePeers.find(
          (p) => value === p.id || value === `${p.id}@example.com`,
        );
        if (!peer) throw new Error("Local preview: use @mei or @alex.");
        const existing = data.requests.find(
          (r) => r.peer.id === peer.id && r.kind === requestKind,
        );
        const accepted = (
          requestKind === "chat" ? data.contacts : data.friends
        ).some((c) => c.id === peer.id);
        if (!existing && !accepted)
          setData({
            ...data,
            requests: [
              ...data.requests,
              {
                id: relationId(data.me.id, peer.id),
                peer,
                kind: requestKind,
                from: data.me.id,
                status: "pending",
              },
            ],
          });
        if (accepted && requestKind === "chat") chooseChat(peer.id);
        setNotice(
          accepted
            ? "Already connected."
            : existing
              ? "A request already exists. Check Requests."
              : "Request sent. Waiting for their approval.",
        );
      } else {
        const result = await api<{ contactId: string; status: string }>(
          "social",
          { action: "connect", identifier, kind: requestKind },
        );
        setData(await api<SocialState>("social"));
        if (result.status === "accepted" && requestKind === "chat")
          chooseChat(result.contactId);
        setNotice(
          result.status === "accepted"
            ? "Already connected."
            : result.status === "declined"
              ? "This request was declined."
              : "Request pending. Check Requests for its status.",
        );
      }
      setRequestKind(null);
      setIdentifier("");
    });
  }
  async function save(message: SocialMessage) {
    if (!message.word || !currentBank) return;
    await run(async () => {
      const word = preview
        ? {
            ...message.word!,
            id: crypto.randomUUID(),
            bankId: currentBank,
            context: "",
            lessonId: "",
            start: 0,
            createdAt: new Date().toISOString(),
          }
        : await api<Word>("social", {
            action: "save",
            messageId: message.id,
            bankId: currentBank,
          });
      onSave(word);
    });
  }
  const incoming =
    data?.requests.filter(
      (r) => r.status === "pending" && r.from !== data.me.id,
    ) || [];
  const outgoing =
    data?.requests.filter(
      (r) => r.from === data.me.id && r.status !== "accepted",
    ) || [];
  let composed = "";
  try {
    composed = composeVocabulary(tokens, library.words);
  } catch {
    composed = "A selected word was removed. Remove its chip to continue.";
  }
  if (!cloud && !preview) return <p>Sign in to use Social.</p>;
  return (
    <section className="social-section" aria-label="Social">
      {error && !requestKind && (
        <p role="alert" className="social-error">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {!data ? (
        <p role="status">Opening conversations…</p>
      ) : (
        <div className="social-layout">
          <aside className="social-contacts">
            <div className="social-panel-title">
              <h2>Chats</h2>
            </div>
            <Button
              className="social-new-chat"
              onClick={() => openRequest("chat")}
              disabled={busy}
            >
              <Plus size={16} /> New chat
            </Button>
            {!data.contacts.length && (
              <p className="social-empty">No accepted chats yet.</p>
            )}
            {data.contacts.map((c) => (
              <button
                disabled={busy}
                className={`social-contact ${active === c.id ? "selected" : ""}`}
                key={c.id}
                onClick={() => chooseChat(c.id)}
                aria-pressed={active === c.id}
              >
                <span className="social-avatar">{c.name[0]}</span>
                <span>
                  <strong>{c.name}</strong>
                </span>
              </button>
            ))}
            <div className="social-panel-title">
              <h2>Requests {incoming.length > 0 && `(${incoming.length})`}</h2>
            </div>
            {incoming.map((r) => (
              <div className="social-request" key={r.id + r.kind}>
                <strong>{r.peer.name}</strong>
                <p>{r.kind === "chat" ? "Chat request" : "Friend request"}</p>
                <div>
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => respond(r, true)}
                  >
                    Accept
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={busy}
                    onClick={() => respond(r, false)}
                  >
                    Decline
                  </Button>
                </div>
              </div>
            ))}
            {!incoming.length && (
              <p className="social-small">No incoming requests.</p>
            )}
            {outgoing.map((r) => (
              <p className="social-small" key={r.id + r.kind}>
                {r.peer.name} · {r.kind === "chat" ? "Chat" : "Friend"} request{" "}
                {r.status === "pending" ? "pending" : "declined"}
              </p>
            ))}
          </aside>
          <div className="social-chat">
            {contact ? (
              <>
                <header className="social-chat-header">
                  <span className="social-avatar">{contact.name[0]}</span>
                  <h2>{contact.name}</h2>
                  {!data.friends.some((f) => f.id === active) && (
                    <Button
                      variant="ghost"
                      className="social-add-friend"
                      disabled={busy}
                      onClick={() => openRequest("friend")}
                    >
                      Add friend
                    </Button>
                  )}
                </header>
                <div
                  className="social-messages"
                  role="log"
                  aria-label="Messages"
                  aria-live="polite"
                >
                  {data.messages
                    .filter((m) => m.participants.includes(active))
                    .map((m) => {
                      const saved =
                        m.word &&
                        library.words.some(
                          (w) =>
                            w.bankId === currentBank &&
                            w.text === m.word!.text &&
                            w.meaning === m.word!.meaning,
                        );
                      return (
                        <div
                          key={m.id}
                          className={`social-message ${m.sender === data.me.id ? "outgoing" : "incoming"}`}
                        >
                          <span className="social-sender">
                            {m.sender === data.me.id ? "You" : contact.name}
                          </span>
                          {m.text && (
                            <div
                              className={`social-bubble ${m.mode === "vocabulary" ? "vocabulary" : ""}`}
                            >
                              {m.mode === "vocabulary" && (
                                <span className="social-mode-label">
                                  <BookOpen size={12} /> Word bank
                                </span>
                              )}
                              <p>{m.text}</p>
                            </div>
                          )}
                          {m.word && (
                            <article className="social-word">
                              <span className="social-eyebrow">
                                SHARED WORD
                              </span>
                              <h3>{m.word.text}</h3>
                              <p className="social-pinyin">{m.word.pinyin}</p>
                              <p>{m.word.meaning}</p>
                              <Button
                                variant="outline"
                                disabled={busy || !currentBank || !!saved}
                                onClick={() => save(m)}
                              >
                                {saved
                                  ? "Saved to word bank"
                                  : "Save to word bank"}
                              </Button>
                            </article>
                          )}
                          <time dateTime={m.createdAt}>
                            {new Date(m.createdAt).toLocaleTimeString([], {
                              hour: "numeric",
                              minute: "2-digit",
                            })}
                          </time>
                        </div>
                      );
                    })}
                  <div ref={end} />
                </div>
                <form
                  className="social-composer"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void send();
                  }}
                >
                  <div className="social-composer-tools">
                    <Button
                      type="button"
                      variant="outline"
                      className="social-mode-toggle"
                      disabled={busy}
                      aria-pressed={mode === "vocabulary"}
                      onClick={() =>
                        setMode((current) =>
                          current === "manual" ? "vocabulary" : "manual",
                        )
                      }
                    >
                      <BookOpen size={16} />
                      {mode === "manual" ? "Word bank" : "Back to typing"}
                    </Button>
                    {mode === "manual" && (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={busy}
                        onClick={() => setPicker(true)}
                      >
                        <BookOpen size={16} /> Share a word
                      </Button>
                    )}
                  </div>
                  {mode === "vocabulary" && (
                    <div className="social-vocabulary-builder">
                      <div className="social-tokens">
                        {tokens.map((token, index) => (
                          <button
                            key={index}
                            type="button"
                            disabled={busy}
                            aria-label={`Remove token ${index + 1}`}
                            onClick={() =>
                              setTokens((current) =>
                                current.filter((_, i) => i !== index),
                              )
                            }
                          >
                            {token.kind === "word"
                              ? wordMap.get(token.id)?.text || "Removed word"
                              : chatFillers.find((f) => f.id === token.id)
                                    ?.text === "\n"
                                ? "↵"
                                : chatFillers.find((f) => f.id === token.id)
                                    ?.text}
                            <X size={12} />
                          </button>
                        ))}
                      </div>
                      <label className="sr-only" htmlFor="vocabulary-search">
                        Search saved words
                      </label>
                      <input
                        id="vocabulary-search"
                        disabled={busy}
                        placeholder="Search by English meaning or pinyin"
                        lang="en"
                        inputMode="text"
                        autoCapitalize="none"
                        autoCorrect="off"
                        autoComplete="off"
                        onKeyDown={(event) => {
                          if (event.key === "Enter") event.preventDefault();
                        }}
                        spellCheck={false}
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                      />
                      <div className="social-vocabulary-options">
                        {filteredWords.map((w) => (
                          <button
                            key={w.id}
                            type="button"
                            disabled={busy || tokens.length >= 100}
                            title={`${w.pinyin} · ${w.meaning}`}
                            onClick={() =>
                              setTokens((current) => [
                                ...current,
                                { kind: "word", id: w.id },
                              ])
                            }
                          >
                            {w.text}
                            <small>
                              {w.pinyin} · {w.meaning}
                            </small>
                          </button>
                        ))}
                        {!filteredWords.length && (
                          <p className="social-small">
                            {library.words.length
                              ? "No matching words."
                              : "Save words to your bank to use this mode."}
                          </p>
                        )}
                      </div>
                      <div
                        className="social-fillers"
                        aria-label="Common fillers"
                      >
                        <span className="social-filler-label">Fillers</span>
                        {chatFillers.map((f) => (
                          <button
                            type="button"
                            key={f.id}
                            disabled={busy || tokens.length >= 100}
                            title={f.meaning}
                            onClick={() =>
                              setTokens((current) => [
                                ...current,
                                { kind: "filler", id: f.id },
                              ])
                            }
                          >
                            {f.id === "newline" ? "↵" : f.text}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {mode === "manual" && selected && (
                    <div className="social-attachment">
                      <BookOpen size={16} /> {selected.text} ·{" "}
                      {selected.meaning}
                      <button
                        type="button"
                        disabled={busy}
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
                    placeholder="Message"
                    maxLength={2000}
                    rows={2}
                    disabled={busy}
                    readOnly={mode === "vocabulary"}
                    value={mode === "manual" ? text : composed}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={enterToSend}
                  />
                  <div className="social-composer-actions">
                    <Button type="submit" disabled={!canSend}>
                      <Send size={16} /> Send
                    </Button>
                  </div>
                </form>
              </>
            ) : (
              <div className="social-empty">
                <h2>Select a chat</h2>
                <p>Send a request or accept one to start messaging.</p>
              </div>
            )}
          </div>
          <aside className="social-friends" aria-label="Friends">
            <div className="social-panel-title">
              <h2>Friends</h2>
              <button
                aria-label="Add friend"
                className="social-add-friend"
                disabled={busy}
                onClick={() => openRequest("friend")}
              >
                <Plus size={18} />
              </button>
            </div>
            {!data.friends.length && (
              <p className="social-small">No friends yet.</p>
            )}
            {data.friends.map((f) => (
              <div className="social-friend" key={f.id}>
                <strong>{f.name}</strong>
                <Button
                  variant="ghost"
                  disabled={busy}
                  onClick={() => void openFriendChat(f)}
                >
                  Open chat
                </Button>
              </div>
            ))}
          </aside>
        </div>
      )}
      <div className="social-save-setting">
        <label htmlFor="social-bank">Save received words to</label>
        <select
          id="social-bank"
          value={currentBank}
          onChange={(e) => setBankId(e.target.value)}
        >
          {library.banks.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        {!library.banks.length && <p>Create a word bank first.</p>}
      </div>
      <Dialog
        open={picker}
        onOpenChange={setPicker}
        title="Share a word"
        description="Only the word, pronunciation, and meaning are shared."
      >
        <input
          aria-label="Search your words"
          placeholder="English meaning or pinyin"
          lang="en"
          autoCapitalize="none"
          spellCheck={false}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="social-word-picker">
          {filteredWords.map((w) => (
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
          {!filteredWords.length && <p>No matching saved words.</p>}
        </div>
      </Dialog>
      <Dialog
        open={!!requestKind}
        onOpenChange={(open) => {
          if (!busy && !open) setRequestKind(null);
        }}
        title={requestKind === "friend" ? "Add friend" : "New chat"}
        description={`Enter a username or full email address. They must accept your ${requestKind === "friend" ? "friend" : "chat"} request.`}
      >
        <form
          className="social-connect"
          onSubmit={(e) => {
            e.preventDefault();
            void requestConnection();
          }}
        >
          <label>
            Username or email
            <input
              required
              maxLength={254}
              autoComplete="off"
              disabled={busy}
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="@username or name@example.com"
            />
          </label>
          {preview && (
            <p className="muted">
              Local preview: @mei or @alex. No real users are contacted.
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          <Button disabled={busy || !identifier.trim()} type="submit">
            Send request
          </Button>
        </form>
      </Dialog>
    </section>
  );
}
