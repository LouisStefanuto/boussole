export type Status = 'draft' | 'open' | 'running' | 'finished';
export type Kind = 'start' | 'control' | 'finish';

export interface RaceEvent {
  id: string;
  name: string;
  invite_code: string;
  status: Status;
  contact: string; // organiser's phone number
  penalty_s: number; // added to the time for each wrong code
}

export interface Georef {
  origin: [number, number]; // [lat, lon]
  x: [number, number, number]; // x_px = a*dlon + b*dlat + c
  y: [number, number, number];
}

export interface MapInfo {
  id: string;
  event_id: string;
  image_path: string;
  width_px: number;
  height_px: number;
  scale: number;
  georef: Georef;
}

export interface Control {
  id: string;
  event_id: string;
  number: number;
  kind: Kind;
  x_px: number;
  y_px: number;
  description: string;
  challenge: string;
  code_hash: string;
}

export interface Course {
  id: string;
  event_id: string;
  name: string;
}

export interface Team {
  id: string;
  event_id: string;
  name: string;
  join_code: string;
  /** Captain's name; absent from races stored by earlier versions. */
  captain?: string;
  members: string[];
  /** The captain's phone, the only one that records the race. */
  device_user_id: string | null;
  course_id: string | null;
  /** When the team gave up during the race. */
  abandoned_at: string | null;
}

export interface Punch {
  id: string;
  team_id: string;
  control_id: string;
  code_entered: string;
  punched_at: string;
}

/** A wrong code entered during the race. */
export interface PunchError {
  id: string;
  team_id: string;
  control_id: string; // the one expected
  code_entered: string;
  entered_at: string;
}

export interface LocalError extends PunchError {
  synced: boolean;
}

export interface Position {
  team_id: string;
  recorded_at: string;
  lat: number;
  lon: number;
  accuracy_m: number | null;
  /** Set by the server. */
  received_at?: string;
}

/** Everything needed to race offline. */
export interface Bundle {
  team: Team;
  event: RaceEvent;
  map: MapInfo;
  courseName: string;
  /** In running order: start, controls, finish. */
  controls: Control[];
}

export interface LocalPunch extends Punch {
  synced: boolean;
}

export interface LeaderboardRow {
  team_id: string;
  team_name: string;
  punched: number;
  total: number;
  duration_s: number | null; // penalties included
  errors: number;
  abandoned: boolean;
}
