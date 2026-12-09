# Live updates: keep an open view current

For an app that shows a board. Three calls keep a view on screen in step with the task files:

1. `watch(root, onChange)`: hear every change of the board.
2. `viewDocument(viewHtml, data)`: the document you put in a sandboxed frame.
3. `frame.contentWindow.postMessage({ t: 'data', data, changes }, '*')`: hand the frame what `watch` just gave you.

"Host", wherever these docs say it, is your app's own code that calls the library. It is not a separate component: the library has no process of its own, and the view (a sandboxed iframe) can fetch nothing and write nothing, so your code is what carries a change from one to the other.

The state lives in the task files, nowhere else. `watch` keeps one thing in memory: the last list of tasks it reported, so it can say what differs next time.

## The flow

```mermaid
sequenceDiagram
    participant A as Agent
    participant F as tasks/*.md
    participant E as Library (watch)
    participant H as Your app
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

Your app registers once; the view registers nothing by hand.

- **Your app listens to the board.** `watch(root, onChange)` reads the board once as a baseline and starts watching every file under `root`. It returns a function that stops the watch.
- **The view listens to your app.** You build the frame with `viewDocument(viewHtml, snapshot(root))`. That document carries the runtime, and the runtime adds the `message` listener. All a view file does is define `onData`.

When the frame has loaded, the runtime calls `onData(data, changes)` with the data that was inlined and empty `changes`, then reports its height.

### 2. A task changes

Anything that writes a file counts: `workboard set`, `workboard new`, an agent editing the file by hand, deleting a file.

1. The file system reports the change. A path with a dot file or dot folder in it (`views/.kanban.prev.html`, `tasks/.id-7`, `.git/…`) is dropped.
2. `watch` waits 120 ms for more changes, so an agent that writes three files in a row causes one report.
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

For `workboard set 6 summary="…" state=done` your `onChange` gets:

```js
{ added: [], removed: [],
  changed: [{ id: 6, fields: ['state', 'summary'], from: 'doing', to: 'done' }],
  files: ['log.md', 'tasks/06-news-scan-11-00.md'] }
```

### 3. The view gets the state

Post one message to every open frame of that board:

```js
frame.contentWindow.postMessage({ t: 'data', data, changes }, '*');
```

The runtime in the frame calls the view's `onData(data, changes)` again and reports the new height. A view that ignores `changes` and draws from `data` is always right. A view that wants to show what just happened reads `changes`: the `feed` template marks a run "new" when its id is in `added`, or in `changed` with a `to`.

## What your app writes

`watch`, `snapshot` and `viewDocument` run in Node; the frame lives in your page. In an app with both sides (Electron, a local server with a web page) the report crosses your own channel between them; the sample leaves that hop out.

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

If your app knows the board's schedule, set `data.schedule` before you post. `framesOf` and `readView` are yours.

A view file that changed is the one case for building the frame again; a data change never needs it, and rebuilding would lose what the view remembers (which runs are new).

The reference viewer (`workboard serve`) is such an app, with a network hop: its server calls `watch`, sends `{data, changes}` to each open page over `/events`, and the page posts it to its frames. A change outside `tasks/` and `log.md` reloads the page instead.

## Limits

- **No history.** `changes` compares with the last report only. A view opened later starts from a fresh snapshot with empty `changes`; it is not told what happened before it opened.
- **One report can hold several changes.** Everything inside the 120 ms window arrives together. A task that went `doing` → `done` inside one window shows `from: 'doing', to: 'done'` once; one that went there and back shows nothing.
- **Ids are the identity.** A task whose `id` is edited is one `removed` and one `added`. A new task that takes the id of a deleted one is `changed`.
- **A view keeps nothing.** What it remembers (which runs are "new") is gone on reload. Anything that must last is a label on a task.
- **A report can be empty.** Files written just before `watch` started may be reported once right after it (macOS does this), and a change to `log.md` or a view touches no task. Then `added`, `removed` and `changed` are all empty; posting it is harmless.
- **A board that goes away ends the watch.** When `root` is deleted, `watch` stops without a last report; it does not say "every task removed".
- **`files` can be empty.** Some platforms do not name the file that changed. `data` and the task `changes` are still right; if you cannot tell whether a view file changed, rebuild the frames.
