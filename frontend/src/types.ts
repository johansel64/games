export type AvatarKey =
  | 'zorro'
  | 'panda'
  | 'rana'
  | 'pulpo'
  | 'leon'
  | 'tigre'
  | 'koala'
  | 'pinguino'
  | 'unicornio'
  | 'mono'
  | 'perro'
  | 'gato';

export type GameStatus = 'available' | 'coming_soon';

export type GamePlayMode = 'room' | 'instant';

export interface Game {
  id: number;
  slug: string;
  name: string;
  description: string;
  category: string;
  min_players: number;
  max_players: number;
  status: GameStatus;
  icon: string;
  theme: string;
  sort_order: number;
  supports_bot?: boolean;
  play_mode: GamePlayMode;
}

export type RoomStatus = 'lobby' | 'playing' | 'finished';

export type GameModeType = 'individual' | 'teams' | 'tournament' | 'league';

export type BotDifficulty = 'easy' | 'normal' | 'hard';

export interface Player {
  id: number;
  nickname: string;
  avatar: string;
  role: 'host' | 'player';
  team: number | null;
  is_bot: boolean;
  is_host: boolean;
  is_you: boolean;
  online: boolean;
  joined_at: string | null;
}

export interface TeamInfo {
  id: number;
  name: string;
  player_ids: number[];
  score: number;
}

export interface LeagueStanding {
  player_id: number;
  nickname: string;
  avatar: string;
  points: number;
  games_played: number;
  position: number;
  active: boolean;
}

export interface TournamentMatch {
  index: number;
  round: number;
  round_name: string;
  p1: number | null;
  p2: number | null;
  winner: number | null;
  session_id: number | null;
  next_match: number | null;
  next_slot: 'p1' | 'p2' | null;
  walkover: boolean;
  replays: number;
  p1_name: string | null;
  p2_name: string | null;
  winner_name: string | null;
  p1_avatar: string | null;
  p2_avatar: string | null;
  winner_avatar: string | null;
}

export interface ModeCategory {
  id: string;
  label: string;
  emoji: string;
}

export interface ModeInfo {
  type: GameModeType;
  min_players: number;
  max_players: number;
  has_bot: boolean;
  bot_difficulty: BotDifficulty | null;
  can_start: boolean;
  block_reason: string | null;
  start_label: string;
  can_rematch: boolean;
  rematch_block_reason: string | null;
  supported_modes: GameModeType[];
  teams: TeamInfo[];
  winning_team_ids: number[];
  playlist_games: Game[];
  league_games: Game[];
  index: number;
  total: number;
  next_game: Game | null;
  league_standings: LeagueStanding[];
  champion_player_ids: number[];
  matches: TournamentMatch[];
  current_match_index: number | null;
  champion_player_id: number | null;
  last_result: Record<string, any> | null;
  categories: ModeCategory[];
  selected_category: string | null;
}

export interface GameSession {
  round_number: number;
  version: number;
  status: 'active' | 'finished';
  state: Record<string, any>;
  started_at: string | null;
  finished_at: string | null;
}

export interface BingoPublicRound {
  round: number;
  modality: string;
  winner_player_ids: number[];
  reason: string;
  at?: number;
}

export interface BingoPublicState {
  phase: 'playing' | 'round_finished' | 'finished';
  round_index: number;
  round_number: number;
  total_rounds: number;
  modalities: string[];
  current_modality: string | null;
  drawn: number[];
  last_number: number | null;
  paused: boolean;
  auto_draw: boolean;
  next_draw_at: number | null;
  scores: Record<string, number>;
  round_winners: number[];
  rounds_history: BingoPublicRound[];
  host_player_id: number;
  forfeited_by: number | null;
}

export interface BingoTvPlayer {
  id: number;
  nickname: string;
  avatar: string;
  is_host: boolean;
}

export interface BingoTvSnapshot {
  server_time: number;
  room: {
    code: string;
    status: RoomStatus;
    game: Game;
  };
  players: BingoTvPlayer[];
  state: BingoPublicState | null;
}

export type Outcome = 'win' | 'draw' | 'loss';

export interface GameResult {
  player_id: number;
  nickname: string;
  avatar: string;
  score: number;
  position: number;
  outcome: Outcome;
  is_you: boolean;
  details: Record<string, any>;
}

export interface Reaction {
  id: number;
  player_id: number;
  nickname: string;
  avatar: string;
  kind: 'emoji' | 'quick';
  content: string;
  created_at: string | null;
}

export interface CustomQuestion {
  id: number;
  prompt: string;
  options: string[];
  created_by_player_id: number;
  created_by_nickname: string;
  created_at: string | null;
  correct_index?: number;
}

export interface Snapshot {
  server_time: number;
  room: {
    code: string;
    status: RoomStatus;
    game: Game;
    host_player_id: number;
    created_at: string | null;
  };
  players: Player[];
  viewer: {
    player_id: number;
    is_host: boolean;
  };
  mode: ModeInfo;
  settings: Record<string, any>;
  session: GameSession | null;
  results: GameResult[] | null;
  custom_questions: CustomQuestion[];
  last_reaction_id: number;
  reactions: Reaction[];
}

export interface RoomPreview {
  code: string;
  status: RoomStatus;
  game: Game;
  host: { nickname: string; avatar: string } | null;
  players_count: number;
  max_players: number;
}

export interface RoomEntryResponse {
  code: string;
  token: string | null;
  snapshot: Snapshot;
}

export interface ReactionResponse {
  reaction: Reaction;
  last_reaction_id: number;
}

export interface ChallengeParticipant {
  nickname: string;
  avatar: string;
  is_host: boolean;
  is_you: boolean;
  score: number | null;
  details: Record<string, string | number | boolean> | null;
  position: number | null;
  submitted_at: string | null;
}

export interface ChallengeViewer {
  player_id: number;
  nickname: string;
  avatar: string;
  is_host: boolean;
  has_result: boolean;
}

export interface ChallengeSnapshot {
  server_time: number;
  challenge: {
    code: string;
    status: 'open' | 'closed';
    created_at: string | null;
    expires_at: string | null;
    max_players: number;
    players_count: number;
    game: Game;
    host: { nickname: string; avatar: string } | null;
  };
  participants: ChallengeParticipant[];
  viewer: ChallengeViewer | null;
}

export interface ChallengeEntryResponse {
  code: string;
  token: string | null;
  snapshot: ChallengeSnapshot;
}

export interface ChallengeScoreResponse {
  improved: boolean;
  snapshot: ChallengeSnapshot;
}
