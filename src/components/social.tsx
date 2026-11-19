"use client";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { BookOpen, Plus, Send } from "lucide-react";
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
import type { Library } from "@/lib/types";
import { Dialog } from "./ui/dialog";
import { Button } from "./ui/button";

const samplePeers = [
  { id: "mei", name: "Mei Chen", username: "mei" },
  { id: "alex", name: "Alex Rivera", username: "alex" },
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
        createdAt: new Date().toISOString(),
      },
    ],
  };
}
export function Social({
  cloud,
  identity,
  library,
  onLookup,
  preview = false,
}: {
  cloud: boolean;
  identity: string;
  library: Library;
  onLookup: (
    text: string,
    context: string,
    offset: number | undefined,
    messageId: string,
  ) => void;
  preview?: boolean;
}) {
  const [data, setData] = useState<SocialState | null>(null);
  const [active, setActive] = useState("");
  const [text, setText] = useState("");
  const [mode, setMode] = useState<"manual" | "vocabulary">("manual");
  const [tokens, setTokens] = useState<VocabularyToken[]>([]);
  const [requestKind, setRequestKind] = useState<RequestKind | null>(null);
  const [query, setQuery] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [builderHeight, setBuilderHeight] = useState(160);
  const drag = useRef<{ y: number; height: number } | null>(null);
  const composer = useRef<HTMLFormElement>(null);
  function resizeBuilder(height: number) {
    const chatHeight = composer.current?.parentElement?.clientHeight ?? 600;
    setBuilderHeight(Math.max(80, Math.min(height, chatHeight - 300)));
  }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const lock = useRef(false);
  const epoch = useRef(0);
  const end = useRef<HTMLDivElement>(null);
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
  const filteredWords = useMemo(
    () => library.words.filter((w) => matchesSocialWord(w, query)),
    [library.words, query],
  );
  const canSend =
    !!contact &&
    !busy &&
    (mode === "manual" ? !!text.trim() : tokens.some((t) => t.kind === "word"));
  function chooseChat(id: string) {
    setActive(id);
    setText("");
    setTokens([]);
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
          tokens: mode === "vocabulary" ? tokens : undefined,
        });
        setText("");
        setTokens([]);
        setData(await api<SocialState>("social"));
      } else {
        const message: SocialMessage = {
          id: crypto.randomUUID(),
          sender: data.me.id,
          participants: [data.me.id, active],
          text: content,
          mode,
          createdAt: new Date().toISOString(),
        };
        setData((current) =>
          current
            ? { ...current, messages: [...current.messages, message] }
            : current,
        );
        setText("");
        setTokens([]);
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
    composed = "A selected word was removed. Use Clear to continue.";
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
                  <strong>
                    {c.name}
                    {c.username && ` (${c.username})`}
                  </strong>
                </span>
              </button>
            ))}
            <div className="social-panel-title social-requests-title">
              <h2>Requests {incoming.length > 0 && `(${incoming.length})`}</h2>
            </div>
            {incoming.map((r) => (
              <div className="social-request" key={r.id + r.kind}>
                <strong>
                  {r.peer.name}
                  {r.peer.username && ` (${r.peer.username})`}
                </strong>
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
                {r.peer.name}
                {r.peer.username && ` (${r.peer.username})`} ·{" "}
                {r.kind === "chat" ? "Chat" : "Friend"} request{" "}
                {r.status === "pending" ? "pending" : "declined"}
              </p>
            ))}
          </aside>
          <div className="social-chat">
            {contact ? (
              <>
                <header className="social-chat-header">
                  <span className="social-avatar">{contact.name[0]}</span>
                  <h2>
                    {contact.name}
                    {contact.username && ` (${contact.username})`}
                  </h2>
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
                    .filter((m) => m.participants.includes(active) && !m.word)
                    .map((m) => {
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
                              <p
                                onPointerUp={(event) => {
                                  const selection = window.getSelection();
                                  if (
                                    !selection ||
                                    selection.isCollapsed ||
                                    !selection.rangeCount
                                  )
                                    return;
                                  const range = selection.getRangeAt(0);
                                  if (
                                    !event.currentTarget.contains(
                                      range.commonAncestorContainer,
                                    )
                                  )
                                    return;
                                  const chosen = selection.toString().trim();
                                  if (chosen && /\p{Script=Han}/u.test(chosen))
                                    onLookup(
                                      chosen,
                                      m.text.slice(
                                        Math.max(
                                          0,
                                          m.text.indexOf(chosen) - 400,
                                        ),
                                        Math.max(
                                          0,
                                          m.text.indexOf(chosen) - 400,
                                        ) + 1200,
                                      ),
                                      Math.min(400, m.text.indexOf(chosen)),
                                      m.id,
                                    );
                                }}
                              >
                                {m.text}
                              </p>
                              {/\p{Script=Han}/u.test(m.text) && (
                                <button
                                  type="button"
                                  className="social-translate"
                                  onClick={() =>
                                    onLookup(
                                      m.text.slice(0, 300),
                                      m.text.slice(0, 1200),
                                      0,
                                      m.id,
                                    )
                                  }
                                >
                                  Translate
                                </button>
                              )}
                            </div>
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
                  ref={composer}
                  className="social-composer"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void send();
                  }}
                >
                  {mode === "vocabulary" && (
                    <div
                      role="separator"
                      tabIndex={0}
                      aria-label="Resize word bank"
                      aria-orientation="horizontal"
                      aria-valuenow={builderHeight}
                      aria-valuemin={80}
                      className="social-resize"
                      onPointerDown={(event) => {
                        drag.current = {
                          y: event.clientY,
                          height: builderHeight,
                        };
                        event.currentTarget.setPointerCapture(event.pointerId);
                      }}
                      onPointerMove={(event) => {
                        if (drag.current)
                          resizeBuilder(
                            drag.current.height +
                              drag.current.y -
                              event.clientY,
                          );
                      }}
                      onPointerUp={() => {
                        drag.current = null;
                      }}
                      onPointerCancel={() => {
                        drag.current = null;
                      }}
                      onKeyDown={(event) => {
                        if (
                          event.key === "ArrowUp" ||
                          event.key === "ArrowDown"
                        ) {
                          event.preventDefault();
                          resizeBuilder(
                            builderHeight +
                              (event.key === "ArrowUp" ? 30 : -30),
                          );
                        }
                      }}
                    />
                  )}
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
                  </div>
                  {mode === "vocabulary" && (
                    <div
                      className="social-vocabulary-builder"
                      style={{ height: builderHeight }}
                    >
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
                    {mode === "vocabulary" && (
                      <>
                        {" "}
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
                        <Button
                          type="button"
                          variant="ghost"
                          disabled={busy || !tokens.length}
                          onClick={() =>
                            setTokens((current) => current.slice(0, -1))
                          }
                        >
                          Undo
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          disabled={busy || !tokens.length}
                          onClick={() => setTokens([])}
                        >
                          Clear
                        </Button>
                      </>
                    )}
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
                <strong>
                  {f.name}
                  {f.username && ` (${f.username})`}
                </strong>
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
