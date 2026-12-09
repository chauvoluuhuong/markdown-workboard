/** The eight states a task can be in. `state` is the only field with a fixed vocabulary. */
export const STATES = ['planning', 'ready', 'doing', 'to_check', 'done', 'waiting', 'blocked', 'failed'] as const;
export type State = (typeof STATES)[number];
export const LABEL: Record<State, string> = { planning: 'Planning', ready: 'Ready', doing: 'Doing', to_check: 'To check', done: 'Done', waiting: 'Waiting', blocked: 'Blocked', failed: 'Failed' };
export const PRIORITIES = ['high', 'normal', 'low'] as const;
export type Priority = (typeof PRIORITIES)[number];

/** Layer 1: what the frontmatter says, plus what the library derives from it. */
export interface Task {
  /** Path of the file, relative to the workboard root (`tasks/04-payments.md`). */
  file: string;
  id: number;
  title: string;
  state: State;
  /** Every frontmatter field as written, including the required ones. Free labels live here. */
  labels: Record<string, string>;
  // --- labels the library understands when present ---
  by: string;
  due: string;
  priority: Priority;
  /** Ids this task waits on (`after: 4, 7`). */
  after: number[];
  // --- derived, never written back ---
  /** Ids from `after` whose task is not done yet. */
  waiting_on: number[];
  /** `after` is satisfied and the state is planning or ready. */
  ready: boolean;
  /** Checkboxes in the body. */
  steps: { done: number; all: number };
  /** Text of the first open checkbox. */
  next: string;
  /** `needs_you: yes`, or a guess from the state and the next step when the label is absent. */
  needs_you: boolean;
  /** Layer 2: the Markdown under the frontmatter. */
  body: string;
  /** Set when the file could not be read as a task (no frontmatter, unclosed frontmatter, unreadable): the task is still listed, with this reason. */
  problem?: string;
}

export interface Query {
  /** `key=a,b` keeps tasks whose value is a or b; `key!=a` drops them. Several filters must all hold. */
  filter?: string[];
  /** A field name; `-field` sorts descending. `priority` and `order` sort by rank/number. */
  sort?: string;
  /** Group by a field. A comma-separated value puts the task in several groups. */
  group?: string;
  /** Order of the groups; unknown groups follow, in the order met. */
  order?: string[];
}

export interface Group { key: string; label: string; tasks: Task[] }

/** What a view's `onData(data, changes)` receives as `data`. */
export interface WorkboardData {
  /** The first `# heading` of portal.md, or the folder name. */
  title: string;
  tasks: Task[];
  /** Lines of log.md without the leading `- `, newest first. */
  log: string[];
  /** Distinct `goal` labels, in the order met. */
  goals: string[];
  /** Set by a host that runs the board on a schedule (a teammate's), absent otherwise. */
  schedule?: Schedule;
}

/** What `watch` reports next to the data: what changed since its last report, by task id. A view gets it as `onData(data, changes)`. */
export interface Changes {
  /** Ids of task files that are new. */
  added: number[];
  /** Ids of task files that are gone. */
  removed: number[];
  /** Tasks whose labels or body differ: the label names (and `body`), plus `from` / `to` when the state moved. */
  changed: { id: number; fields: string[]; from?: State; to?: State }[];
  /** The files touched, relative to the board (`tasks/04-payments.md`, `views/kanban/index.html`); empty where the platform does not say. */
  files: string[];
}

/** A board's schedules as its host knows them (the `runs` template draws `next`). Times are ISO strings. */
export interface Schedule {
  /** schedules switched on, and all of them */
  on: number;
  total: number;
  /** the next run's time, and how the host says it ("tomorrow 08:30") */
  next?: string;
  next_text?: string;
  /** the newest run: when, and whether it ran, ran late or failed */
  last?: { at: string; result: 'ran' | 'ran late' | 'failed'; text?: string };
  /** the whole line, as the host's `{{schedule}}` writes it; "" without schedules */
  text: string;
}
