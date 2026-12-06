# Social: consent and vocabulary composer draft

Social is available to signed-in users. Guests who select its navigation tab go to sign-in; the normal workspace does not load sample conversations. `/preview/social` is a development-only design fixture using sample chats and requests inside the real workspace shell, not a guest feature or hosted route.

## Chats and friends

A username or full verified email creates a request. The sender has consented by requesting; only the recipient can accept or decline. Pending, declined, duplicate, or crossed requests never authorize sending. Accepting friendship adds both people to their Friends lists and allows either friend to open a chat directly. The Open chat action verifies accepted friendship on the server and creates an accepted chat without another username lookup or request. Non-friends still need an accepted chat request. Friends appear on the right at desktop widths and below the conversation on smaller screens.

One `socialRelations` document per unordered pair holds separate `chat` and `friend` consent states. The server checks accepted chat consent for every send. Earlier Social previews used unilateral `contacts` lists; these no longer count as permission. Old messages remain stored, but both people must establish accepted chat consent or accepted friendship before continuing. Declined requests cannot be repeatedly resent in this initial version. Blocking, removal, cancellation, and request reopening can be designed separately.

## Two message modes

| Mode | Composer | Recipient sees |
| --- | --- | --- |
| Type message | Editable text; optional shared word card | Standard message bubble |
| Word bank only | Ordered saved-word chips plus common fillers; read-only message preview | Theme-colored border/background plus a **Word bank** label |

Both modes use Enter to send and Shift+Enter for a newline. Enter during Chinese IME composition confirms the current character without sending. Empty messages and repeated keydown sends are blocked while a send is in flight. Switching mode retains its draft until sending or changing chats.

The initial vocabulary composer searches saved pinyin and English meaning locally and shows up to 40 matching results. Clicking a result appends a token; clicking its chip removes that occurrence. Repeated words are allowed. Sent messages snapshot the server-composed text, so later edits to the bank do not rewrite history. Selecting vocabulary mode requires at least one saved word; a client cannot submit arbitrary typed text with a vocabulary badge.

A small built-in filler palette supplies 我, 你, 是, 不, 和, 的, 了, 嗎, punctuation, and line breaks. Fillers are available automatically, but are kept separate from the learner's personal bank and study counts. They are identified and validated by a server-owned allowlist. Messages allow up to 100 tokens and 2,000 characters.

## Next usability iteration

Before investing in a larger picker, test a few real conversations and measure time to compose a sentence. Candidates: search-as-you-type with keyboard selection, pinyin without tone marks, recently used words, bank filters, chip reordering, and keeping search focus after insertion. The current UI is a functional draft; these interactions and the filler vocabulary should be refined based on learner feedback. The Word bank label remains visible in addition to colour for accessibility.

## Keyboard input

Messages use the user’s keyboard language, including native Mandarin input methods. There is no built-in pinyin converter. English/pinyin search remains available in Word Bank.

The desktop chat uses a viewport-sized frame. Opening Word Bank reduces the scrollable message area while keeping the message textbox and Send button anchored. Filler buttons have their own row and never modify the search query.

Chats and Friends use separate floating panels; New chat sits in Chats. Social has no page heading or workspace footer. The Word bank button uses sentence case.

