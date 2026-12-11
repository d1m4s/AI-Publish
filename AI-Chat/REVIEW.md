# Chat app review

## Findings

1. **Replies could be written to the wrong conversation.** `sendMessage` used shared global `history` after awaiting the network request. Selecting another chat while a reply was pending changed the active history and could attach the reply to that chat.
2. **Failed replies were not retained.** The error appeared in the message pane but was not added to the saved conversation, so it disappeared after switching chats or reloading.
3. **Client-provided system instructions were forwarded upstream.** The endpoint accepted `system` messages from the browser even though users can edit requests in developer tools.
4. **Oversized request bodies were destroyed without a clear HTTP response.** The body reader also counted JavaScript characters rather than encoded bytes.
5. **The server did not validate malformed or oversized request outcomes with appropriate status codes.** Malformed JSON and oversized requests now receive 400 and 413 responses.

## Fixes applied

- Capture the conversation and request history before the fetch, and store the eventual reply or error against that captured conversation. Only render it in the pane if that conversation is still selected.
- Persist failed assistant responses so the visible conversation matches saved history.
- Accept only `user` and `assistant` roles from browser requests.
- Enforce the request body limit using UTF-8 byte length and return an explicit 413 response when exceeded.
- Return 400 for invalid JSON.

## Verification

Pending local syntax and HTTP checks. No request will be sent to the OpenRouter API during verification.

Verification completed:

- `node --check server.js` — passed.
- `node --check public/app.js` — passed.
- Local HTTP smoke checks — `/` and `/app.js` returned 200, malformed JSON returned 400, and a request over 1 MB returned 413.
- No OpenRouter request was made.

The asynchronous conversation-switch behavior was fixed by inspection; it was not browser-automated in this environment.
