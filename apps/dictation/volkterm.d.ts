// What VolkTerm gives an app's page, as `window.volkterm`. A refused call rejects with an Error that says why.

type VolktermValue = string | number | boolean | null;
type VolktermRow = Record<string, any>;
/** Values for `?` in order, or for `:name` by name. */
type VolktermParams = VolktermValue[] | Record<string, VolktermValue>;

interface VolktermDatabase {
  query<Row = VolktermRow>(sql: string, params?: VolktermParams): Promise<Row[]>;
  run(sql: string, params?: VolktermParams): Promise<{ changes: number; lastId: number } | VolktermRow[]>;
  /** All of them or none. */
  batch(statements: (string | [sql: string, params?: VolktermParams])[]): Promise<({ changes: number; lastId: number } | VolktermRow[])[]>;
  /** Runs the scripts this database has not seen yet, one for each version; answers with the version it is at. */
  migrate(versions: string[]): Promise<number>;
}

interface VolktermResponse {
  readonly status: number;
  readonly ok: boolean;
  readonly url: string;
  /** By lowercase name. */
  readonly headers: Record<string, string>;
  text(): Promise<string>;
  json(): Promise<any>;
  bytes(): Promise<Uint8Array>;
}

interface VolktermJob {
  name: string;
  /** `every 30m` or `at 09:00`. */
  schedule: string;
  running: boolean;
  /** When it last ended and when it runs next, in milliseconds; `next` is missing while the person has it off. */
  last?: number;
  next?: number;
  /** Why the last run failed. */
  error?: string;
}

interface VolktermSession {
  id: string;
  name: string;
  folder: string;
  workspace: string;
  workspaceName: string;
  /** What its agent is doing, when it has one. */
  status: string | null;
}

interface VolktermConversation {
  /** The agent command's name. */
  agent: string;
  model: string | null;
  /** As `start` takes it back. */
  modelID: string | null;
  contextPercent: number | null;
  folder: string | null;
  started: number;
  /** The terminal is still there. */
  open: boolean;
  /** `start({ resume })` can carry it on. */
  resumable: boolean;
  messages: { id: string; role: 'user' | 'assistant'; text: string; time: string | null }[];
}

interface VolktermFile {
  name: string;
  /** Inside the folder, `/` between its parts. */
  path: string;
  folder: boolean;
  /** In bytes; 0 for a folder. */
  size: number;
  /** In milliseconds. */
  changed: number;
}

/** Paths are inside the folder, such as `cards/one.png`; `..` and links that lead out of it are refused. */
interface VolktermFolder {
  list(path?: string): Promise<VolktermFile[]>;
  /** Null when there is no such file. */
  info(path: string): Promise<VolktermFile | null>;
  read(path: string): Promise<Uint8Array>;
  readText(path: string): Promise<string>;
  /** Replaces the file whole and makes the folders on the way to it. */
  write(path: string, data: string | Blob | ArrayBuffer | ArrayBufferView): Promise<void>;
  /** Deletes what is in the app's own folder; on a Mac a file of another folder goes to the Trash. */
  remove(path: string): Promise<null>;
  rename(path: string, to: string): Promise<null>;
  makeFolder(path: string): Promise<null>;
  /** Shows it in Finder or the file manager. */
  reveal(path?: string): Promise<null>;
  /** An address for `<img>`, `<video>` and `<audio>`, good while the page is open. */
  url(path: string): Promise<string>;
}

interface VolktermCommandEnd {
  id: string;
  /** 0 when all went well. */
  status: number;
  /** Why VolkTerm ended it: `person`, `timeout` or `quit`. */
  stopped: string | null;
  /** What it printed, errors included; the last 8 MB. */
  output: string;
}

type VolktermOutput = (text: string, isError: boolean) => void;

interface VolktermState {
  language: string;
  theme: { text: string; background: string };
  workspace?: string;
  development: boolean;
}

interface Volkterm {
  /** The database `main`. */
  readonly db: VolktermDatabase;
  /** Another one; `data` in app.json says whether it is the workspace's or everybody's. */
  openDatabase(name: string): VolktermDatabase;
  readonly store: {
    get(key: string): Promise<any>;
    set(key: string, value: unknown): Promise<null>;
    remove(key: string): Promise<null>;
    keys(): Promise<string[]>;
  };
  /** Keys of app.json's `keys`. The page never sees one: `{{key:NAME}}` in a request stands for it. */
  readonly keys: {
    has(name: string): Promise<boolean>;
    /** VolkTerm asks the person; true when the key is set afterwards. */
    ask(name: string): Promise<boolean>;
    remove(name: string): Promise<boolean>;
  };
  /** A request to a site of `permissions.network`. */
  fetch(url: string | URL, options?: {
    method?: string; headers?: Record<string, string>; body?: string;
    /** Signs in as `user` with the key of that name as the password. */
    basic?: { user: string; key: string };
  }): Promise<VolktermResponse>;
  /** A service of `services.expose`, started when it does not run; `timeout` in seconds, 60 unless said and 600 at most. */
  service(name: string): {
    fetch(path: string, options?: { method?: string; headers?: Record<string, string>; body?: string; timeout?: number }): Promise<VolktermResponse>;
  };
  readonly services: {
    state(): Promise<{ state: 'stopped' | 'starting' | 'running' | 'failed'; error: string | null }>;
    /** Starts them all and settles once they run; the first time Docker downloads them, which takes minutes. */
    start(): Promise<{ state: 'running'; error: null }>;
  };
  /**
   * A program of `programs` that stays up on this computer. `fetch` starts it when it does not run. With `onText` the answer
   * comes as it is written, and `response.text()` has all of it at the end.
   */
  program(name: string): {
    state(): Promise<{ state: "stopped" | "starting" | "running" | "failed"; error: string | null }>;
    start(): Promise<{ state: string; error: string | null }>;
    stop(): Promise<{ state: string; error: string | null }>;
    log(): Promise<string>;
    fetch(path: string, options?: {
      method?: string; headers?: Record<string, string>; body?: string; onText?(text: string): void; signal?: AbortSignal;
    }): Promise<{ status: number; ok: boolean; headers: Record<string, string>; text(): Promise<string>; json(): Promise<any>; bytes(): Promise<Uint8Array> }>;
  };
  /**
   * What the app can fetch again, such as a model: one folder for all workspaces, in no copy of its data, removed with the app.
   * `get` takes a file of any size from a site of `permissions.network`. It goes on without the page: ask for it again to
   * follow it. A stopped one continues where it was; `discard` drops what came.
   */
  readonly downloads: VolktermFolder & {
    get(url: string, path: string, options?: { sha256?: string; onProgress?(now: { received: number; total: number }): void; signal?: AbortSignal }): Promise<void>;
    /** Where the folder is, for a file that a program reads. */
    path(): Promise<string>;
    /** The addresses on their way now. */
    active(): Promise<string[]>;
    discard(path: string): Promise<void>;
  };
  /** The app's own folder, with its data; `data.files` in app.json says whether it is the workspace's or everybody's. */
  readonly files: VolktermFolder;
  /** One of app.json's `folders`. */
  folder(name: string): VolktermFolder & {
    /** Null while the person has not chosen it. */
    path(): Promise<string | null>;
    /** The person chooses it in the system's dialog; answers with its path, null when they did not. */
    ask(): Promise<string | null>;
    forget(): Promise<null>;
  };
  /**
   * Runs one of app.json's `commands` and settles when it ends, with any status. It goes on when the page closes:
   * `commands.list()` finds it again. One with `terminal` opens a tile and answers with its `session`.
   */
  run(command: string, input?: Record<string, unknown>, options?: {
    /** As it comes. */
    onOutput?: VolktermOutput;
    onStart?: (id: string) => void;
    stdin?: string;
  }): Promise<VolktermCommandEnd & { session?: string }>;
  readonly commands: {
    /** Those that run and the last 10 that ended, in this workspace; `status` is null while one runs. */
    list(): Promise<{ id: string; command: string; started: number; status: number | null; stopped: string | null }[]>;
    /** All it printed so far, then the rest, until it ends. */
    follow(id: string, onOutput?: VolktermOutput): Promise<VolktermCommandEnd>;
    /** With everything it started. */
    stop(id: string): Promise<null>;
  };
  /** The person's terminals; needs `permissions.sessions`. */
  readonly sessions: {
    list(): Promise<VolktermSession[]>;
    /** The names of the person's agent commands. */
    agents(): Promise<string[]>;
    /** The agents VolkTerm knows, and whether this computer has them; `start` takes the id of one as `agent`. */
    programs(): Promise<{ id: string; name: string; command: string; installed: boolean }[]>;
    /** What `start` can take as `model` for that agent; empty when VolkTerm does not know. */
    models(agent: string): Promise<{ id: string; name: string }[]>;
    select(id: string): Promise<null>;
    /** Types one line into a terminal and leaves Enter to the person: a line end becomes a space. Needs `permissions.typing`. */
    type(id: string, text: string): Promise<null>;
    /** Opens a terminal in this workspace once the person agrees; answers with its id. */
    start(options: {
      name?: string; folder?: string; agent?: string; message?: string;
      /** Such as `opus` or `gpt-6-luna`, in place of the agent command's own. */
      model?: string;
      /** The id of a terminal this app opened, closed or not: its agent carries on that conversation, in its folder. */
      resume?: string;
      /** A program of this app that answers in place of the agent's own service; `model` is then the name of its model. For Claude Code and Codex. */
      program?: string;
      /** How many tokens that model holds, for the agent to make room in time. */
      context?: number;
    }): Promise<string>;
    /** What the person and the agent wrote in a terminal this app opened, closed or not, oldest first, without what the
     * agent's tools printed; needs `permissions.conversations`. `after` is the id of the last message you have. */
    conversation(id: string, options?: { limit?: number; after?: string }): Promise<VolktermConversation>;
  };
  /** Shows a notification whose click opens the app, 20 an hour at most; needs `permissions.notifications`. */
  notify(notice: { title: string; body?: string }): Promise<null>;
  /** The same at a time to come, 7 days ahead at most, though the tile is closed; VolkTerm forgets it when it quits.
   * Another with that `id` takes its place, and null takes it back. */
  remind(id: string, notice: { at: number; title: string; body?: string } | null): Promise<null>;
  /** The number on the app's icon in the apps panel, such as what is new; 0 takes it off. */
  badge(count: number): Promise<null>;
  /** The person's Claude Code, without tools; needs `permissions.agent`. */
  readonly agent: {
    /** Answers in `fields`, such as `{ score: 'number', why: 'string' }`; one question at a time, on their subscription. */
    ask<T = Record<string, any>>(prompt: string, options: {
      fields: Record<string, 'string' | 'number' | 'boolean' | 'list'>;
      /** `haiku` unless said. */
      model?: string;
      /** One of `list()`; the first unless said. */
      agent?: string;
    }): Promise<T>;
    /** The names of the agent commands that can answer. */
    list(): Promise<string[]>;
  };
  /** The jobs of `app.json`. */
  readonly jobs: {
    list(): Promise<VolktermJob[]>;
    /** Runs one now in the background page. */
    run(name: string): Promise<null>;
  };
  /** In the background page: does the job of that name. The page closes when the promise settles, after 10 minutes at most besides those of its commands. */
  onJob(handler: (name: string) => unknown): void;
  /** Has another app do one of its actions, named in `uses`, and gives what it answers. The person allows the first call. */
  call<T = Record<string, any>>(action: string, input?: Record<string, unknown>): Promise<T>;
  /** The actions of `uses` that are on this computer. */
  actions(): Promise<{ action: string; app: string; title: string }[]>;
  /**
   * In the background page: does the action of that name of app.json's `actions` and returns the fields of its `output`.
   * `from` is the app that called, null for the person, a pipeline or an agent.
   */
  onAction(handler: (name: string, input: Record<string, any>, caller: { from: string | null }) => unknown): void;
  /** In a tile: a job or an action of this app ended, `error` saying why when it failed. */
  onJobEnd(handler: (job: { name: string; error: string | null }) => void): void;
  /** Opens a web address in the person's browser; needs `permissions.links`. */
  open(url: string | URL): Promise<null>;
  /** An agent or a command wrote into this app's database: read it again. */
  onDataChange(handler: (change: { database: string }) => void): void;
  /** Now and at every change of the theme or the language. */
  onUpdate(handler: (state: VolktermState) => void): void;
  /** What `volktermctl canvas send` sends. */
  onMessage(handler: (message: any) => void): void;
}

declare const volkterm: Volkterm;
interface Window { readonly volkterm: Volkterm }
