# Live updates: from a task file to an open view

How a change in a task file reaches a view that is already on screen. Three parties take part:

| Party | Where it runs | Its part |
|---|---|---|
| **Engine** | the host's Node process (this library) | Reads the files, notices changes, says what changed. |
| **Host** | an app that embeds the engine (Chorus, or the reference viewer) | Owns the frames; passes the engine's report on to them. |
| **View** | a sandboxed iframe | Draws the data it is given. It can fetch nothing and write nothing. |

The state lives in the task files, nowhere else. The engine keeps one thing in memory: the last list of tasks it reported, so it can say what differs next time.

## The flow

```mermaid
sequenceDiagram
    participant A as Agent
    participant F as tasks/*.md
    participant E as Engine (watch)
    participant H as Host
    participant V as View (iframe)

    Note over H,V: 1. Start listening
    H->>E: watch(root, onChange)
    E->>F: snapshot(root), kept as the baseline
    H->>V: iframe srcdoc = viewDocument(html, snapshot(root))
    V->>V: runtime listens for messages, then onData(data, no changes)
    V-->>H: {t:'size', h}

    Note over A,V: 2. A task changes
    A->>F: workboard set 6 state=done
    F-->>E: file event (dot files ignored, 120 ms debounce)
    E->>F: snapshot(root)
    E->>E: diff(baseline, now), now is the new baseline
    E->>H: onChange(data, changes)

    Note over H,V: 3. The view gets the state
    H->>V: postMessage({t:'data', data, changes})
    V->>V: onData(data, changes), draws again
    V-->>H: {t:'size', h}
```

### 1. Start listening

There are two registrations, and the view makes neither by hand.

- **The host listens to the engine.** `watch(root, onChange)` reads the board once as a baseline and starts watching every file under `root`. It returns a function that stops the watch.
- **The view listens to the host.** The host builds the frame with `viewDocument(viewHtml, snapshot(root))`. That document carries the runtime, and the runtime adds the `message` listener. All a view file does is define `onData`.

When the frame has loaded, the runtime calls `onData(data, changes)` with the data that was inlined and empty `changes`, then reports its height.

### 2. A task changes

Anything that writes a file counts: `workboard set`, `workboard new`, an agent editing the file by hand, deleting a file.

1. The file system reports the change. A path with a dot file or dot folder in it (`views/.kanban.prev.html`, `tasks/.id-7`, `.git/…`) is dropped.
2. The engine waits 120 ms for more changes, so an agent that writes three files in a row causes one report.
3. It reads the whole board again and compares the tasks with the baseline, by `id`.
4. It calls `onChange(data, changes)` and keeps the new tasks as the baseline.

`data` is the whole board (`WorkboardData`), the same shape a view gets on load. `changes` is:

```ts
interface Changes {
  added: number[];      // ids of task files that are new
  removed: number[];    // ids of task files that are gone
  changed: { id: number; fields: string[]; from?: State; to?: State }[];
  files: string[];      // files touched, relative to the board
}
```

For `workboard set 6 summary="…" state=done` the host hears:

```js
{ added: [], removed: [],
  changed: [{ id: 6, fields: ['state', 'summary'], from: 'doing', to: 'done' }],
  files: ['log.md', 'tasks/06-quet-tin-11-00.md'] }
```

### 3. The view gets the state

The host posts one message to every open frame of that board:

```js
frame.contentWindow.postMessage({ t: 'data', data, changes }, '*');
```

The runtime in the frame calls the view's `onData(data, changes)` again and reports the new height. A view that ignores `changes` and draws from `data` is always right. A view that wants to show what just happened reads `changes`: the `feed` template marks a run "new" when its id is in `added`, or in `changed` with a `to`.

## What a host writes

```js
import { snapshot, viewDocument, watch } from '@chauvoluuhuong/markdown-workboard';

// open a view
iframe.sandbox = 'allow-scripts';
iframe.srcdoc = viewDocument(viewHtml, snapshot(root));

// keep it current
const stop = watch(root, (data, changes) => {
  const viewChanged = changes.files.some(f => f.startsWith('views/'));
  for (const frame of framesOf(root)) {
    if (viewChanged) frame.srcdoc = viewDocument(readView(frame), data);        // the view file itself changed: build it again
    else frame.contentWindow.postMessage({ t: 'data', data, changes }, '*');   // only the data changed: keep it running
  }
});

// when the board is closed
stop();
```

A host that knows the board's schedule sets `data.schedule` before it posts. `framesOf` and `readView` are the host's own.

The reference viewer (`workboard serve`) does the same across a network hop: its server calls `watch`, sends `{data, changes}` to each open page over `/events`, and the page posts it to its frames. A change outside `tasks/` and `log.md` reloads the page instead.

## Limits

- **No history.** `changes` compares with the last report only. A view opened later starts from a fresh snapshot with empty `changes`; it is not told what happened before it opened.
- **One report can hold several changes.** Everything inside the 120 ms window arrives together. A task that went `doing` → `done` inside one window shows `from: 'doing', to: 'done'` once; one that went there and back shows nothing.
- **Ids are the identity.** A task whose `id` is edited is one `removed` and one `added`. A new task that takes the id of a deleted one is `changed`.
- **A view keeps nothing.** What it remembers (which runs are "new") is gone on reload. Anything that must last is a label on a task.
- **A report can be empty.** Files written just before `watch` started may be reported once right after it (macOS does this), and a change to `log.md` or a view touches no task. Then `added`, `removed` and `changed` are all empty; posting it is harmless.
- **`files` can be empty.** Some platforms do not name the file that changed. `data` and the task `changes` are still right; a host that cannot tell whether a view file changed should rebuild its frames.
