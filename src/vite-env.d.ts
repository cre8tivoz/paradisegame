/// <reference types="vite/client" />

interface ThreeGameDiagnostics {
  frame: number;
  elapsed: number;
  complete: boolean;
  completedSceneId: string | null;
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
}

interface Window {
  __THREE_GAME_DIAGNOSTICS__?: ThreeGameDiagnostics;
  __THREE_GAME_TEST_HOOKS__?: ThreeGameTestHooks;
}
