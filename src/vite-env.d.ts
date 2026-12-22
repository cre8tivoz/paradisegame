/// <reference types="vite/client" />

interface ThreeGameDiagnostics {
  frame: number;
  elapsed: number;
  complete: boolean;
  completedSceneId: string | null;
  chapter: 'scene1' | 'chapter2' | 'chapter3' | 'chapter4';
  chapter3: ReturnType<import('./chapter3/Chapter3.ts').Chapter3['debugState']> | null;
  chapter4: ReturnType<import('./chapter4/Chapter4.ts').Chapter4['debugState']> | null;
  chapter2: Chapter2Diagnostics | null;
  score: number;
  targetScore: number;
  player: {
    position: { x: number; y: number; z: number };
    speed: number;
    surface: string;
  };
  storey: number;
  focusedId: string | null;
  interactionState: string;
  inRange: boolean;
  evidence: string[];
  filedCount: number;
  gates: string[];
  gateCount: number;
  targetGateCount: number;
  bagged: string[];
  rosieStation: string;
  morettiState: string;
  dialogue: {
    active: boolean;
    graphId: string | null;
    nodeId: string | null;
  };
  notebookOpen: boolean;
  audioUnlocked: boolean;
  renderer: {
    calls: number;
    triangles: number;
    geometries: number;
    textures: number;
  };
  canvas: {
    clientWidth: number;
    clientHeight: number;
    width: number;
    height: number;
    dpr: number;
  };
}

interface Chapter2Diagnostics {
  active: boolean;
  /**
   * 'opening' is the night squad room, 'morning' is the next-morning squad
   * room, 'bar' is Mahoney's Bar before the lunch crowd, 'lodge' is the
   * Paradise Lodge reception and stair hall, and 'office' is Sterling & Co.
   * on Acland Street.
   */
  phase: 'opening' | 'morning' | 'bar' | 'lodge' | 'office';
  transitioning: boolean;
  stage: number;
  introDone: boolean;
  openingDone: boolean;
  morningIntroDone: boolean;
  recordOpen: boolean;
  complaintOpen: boolean;
  complaintRead: boolean;
  leadDone: boolean;
  barIntroDone: boolean;
  barmanTalked: boolean;
  lodgeIntroDone: boolean;
  rosieTalked: boolean;
  markTalked: boolean;
  officeIntroDone: boolean;
  sterlingTalked: boolean;
  officeKnown: boolean;
  caseMade: boolean;
  place: 'street' | 'station' | 'office';
  indoors: 'bar' | 'lodge' | null;
  mapOpen: boolean;
  selectedId: string | null;
  interactionState: string;
  dialogue: { active: boolean; graphId: string | null; nodeId: string | null };
}

interface ThreeGameTestHooks {
  /** Re-seed the game RNG; all gameplay randomness must flow through it. */
  seed(value: number): void;
  /** Jump to a named state for baselines: 'active-play' | 'complete'. */
  setState(name: string): void;
  /** Freeze the simulation while continuing to render the current frame. */
  setPausedForScreenshot(paused: boolean): void;
  /** Freeze ambient/idle animation time so screenshots are stable. */
  setReducedMotion(enabled: boolean): void;
  /** Hide debug UI (lil-gui) before capturing. */
  hideDebugUi(hidden: boolean): void;
  /** Remove the opening title card immediately. */
  skipTitleCard(): void;
  /** Settle the opening title card immediately. */
  settleTitleCard(): void;
  /** Jump to the wide dollhouse view, or back to following Miller. */
  setCameraView(view: 'overview' | 'follow'): void;
  /** Skip the ending fade and mount the Chapter 2 opening. */
  startChapter2(): void;
}

interface Window {
  __THREE_GAME_DIAGNOSTICS__?: ThreeGameDiagnostics;
  __THREE_GAME_TEST_HOOKS__?: ThreeGameTestHooks;
}
