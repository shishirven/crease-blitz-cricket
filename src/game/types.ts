export type Vec3 = { x: number; y: number; z: number };

export type Mode = "blitz" | "chase" | "super";

export type ShotDir = "off" | "leg" | "straight" | "defend";

export type ShotId =
  | "coverDrive"
  | "straightDrive"
  | "pull"
  | "squareCut"
  | "flick"
  | "sweep"
  | "loftCover"
  | "loftStraight"
  | "loftPull"
  | "loftCut"
  | "slogSweep"
  | "slog"
  | "defend";

export type TimingLabel =
  | "TOO EARLY"
  | "EARLY"
  | "GOOD"
  | "PERFECT!"
  | "LATE"
  | "TOO LATE"
  | "BEATEN";

export type LengthClass = "yorker" | "full" | "good" | "short" | "bouncer";

export type DeliveryKind =
  | "fast"
  | "swing"
  | "seam"
  | "yorker"
  | "bouncer"
  | "offspin"
  | "legspin";

export type Phase =
  | "menu"
  | "intro"
  | "runup"
  | "flight"
  | "inplay"
  | "result"
  | "overbreak"
  | "summary";

export type Dismissal = "bowled" | "caught" | "lbw";

export type ContactQuality =
  | "middled"
  | "thickEdge"
  | "topEdge"
  | "mishit"
  | "defended"
  | "beaten"
  | "none";

export type BallPill = "·" | "W" | "0" | "1" | "2" | "3" | "4" | "6";

export type Pose = {
  rootX: number;
  rootZ: number;
  hipY: number;
  lean: number;
  yaw: number;
  headDrop: number;
  frontFootX: number;
  frontFootZ: number;
  backFootX: number;
  backFootZ: number;
  handleX: number;
  handleY: number;
  handleZ: number;
  toeX: number;
  toeY: number;
  toeZ: number;
  faceX: number;
  faceY: number;
  faceZ: number;
};

export type Ball = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  swingAx: number;
  bounced: boolean;
  bounceCount: number;
  rolling: boolean;
};

export type Delivery = {
  kind: DeliveryKind;
  line: number;
  lengthZ: number;
  speed: number;
  swingAx: number;
  seam: number;
  spin: number;
  restitution: number;
  release: Vec3;
  velocity: Vec3;
  label: string;
  bounceX: number;
  bounceZ: number;
};

export type Fielder = {
  id: string;
  role: string;
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  vx: number;
  vz: number;
  state: "idle" | "run" | "dive" | "catch" | "throw" | "celebrate" | "appeal";
  dive: number;
  kit: "field" | "keep" | "bowl" | "ump";
};

export type StumpBody = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  ang: number;
  spin: number;
  fallen: boolean;
};

export type WagonShot = {
  runs: number;
  angle: number;
  dist: number;
  boundary: 0 | 4 | 6;
  wicket: boolean;
  label: string;
};

export type FrameInput = {
  shot: ShotDir | null;
  loft: boolean;
  start: boolean;
};

export type Swing = {
  shot: ShotId;
  dir: ShotDir;
  loft: boolean;
  start: number;
  contactAt: number;
  duration: number;
  contactPhase: number;
  aim: Vec3;
  error: number;
  timing: TimingLabel;
};

export type MatchStats = {
  runs: number;
  wickets: number;
  balls: number;
  fours: number;
  sixes: number;
  dots: number;
};

export type GameEvent =
  | { type: "release"; kind: DeliveryKind }
  | { type: "bounce" }
  | { type: "bat"; perfect: boolean; quality: ContactQuality }
  | { type: "four"; text: string }
  | { type: "six"; text: string; meters: number }
  | { type: "wicket"; dismissal: Dismissal; text: string }
  | { type: "appeal"; given: boolean }
  | { type: "stumps" }
  | { type: "ui" };

export type Banner = {
  kicker: string;
  title: string;
  sub: string;
  kind: "info" | "four" | "six" | "wicket" | "timing";
  life: number;
};

export type PublicState = {
  mode: Mode;
  phase: Phase;
  time: number;
  seed: number;
  target: number | null;
  maxWickets: number;
  maxBalls: number;
  stats: MatchStats;
  overBalls: BallPill[];
  batterName: string;
  batterIndex: number;
  bowlerName: string;
  delivery: Delivery | null;
  ball: Ball;
  trail: Vec3[];
  pose: Pose;
  backlift: number;
  swing: Swing | null;
  swingPhase: number;
  fielders: Fielder[];
  bowler: Fielder;
  keeper: Fielder;
  umpire: Fielder;
  stumps: StumpBody[];
  bails: StumpBody[];
  bounceMarker: { x: number; z: number; kind: DeliveryKind; length: LengthClass } | null;
  idealPressTime: number;
  timingNeedle: number;
  timingVisible: boolean;
  lastTiming: TimingLabel | null;
  lastQuality: ContactQuality;
  lastContactDist: number;
  minBatBallDist: number;
  struck: boolean;
  dismissal: Dismissal | null;
  banner: Banner | null;
  commentary: string;
  wagon: WagonShot[];
  hitStop: number;
  slowMo: number;
  shake: number;
  impact: { x: number; y: number; z: number; life: number; perfect: boolean } | null;
  fourPulse: number;
  sixShow: number;
  sixMeters: number;
  appeal: boolean;
  finger: boolean;
  won: boolean | null;
  events: GameEvent[];
  resultHold: number;
  creaseFlash: number;
};
