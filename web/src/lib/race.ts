import type { Control, LocalError, LocalPunch, PunchError } from './types';

export async function hashCode(controlId: string, code: string): Promise<string> {
  const data = new TextEncoder().encode(`${controlId}:${code}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** The next control to punch, or undefined if the course is done. */
export function nextControl(controls: Control[], punches: LocalPunch[]): Control | undefined {
  const done = new Set(punches.map((p) => p.control_id));
  return controls.find((c) => !done.has(c.id));
}

export type PunchResult =
  | { ok: true; control: Control; punch: LocalPunch }
  | { ok: false; reason: 'wrong' | 'other' | 'done' };

export async function tryPunch(
  teamId: string,
  controls: Control[],
  punches: LocalPunch[],
  code: string,
  now: Date = new Date(),
): Promise<PunchResult> {
  const next = nextControl(controls, punches);
  if (!next) return { ok: false, reason: 'done' };
  if ((await hashCode(next.id, code)) === next.code_hash) {
    return {
      ok: true,
      control: next,
      punch: {
        id: crypto.randomUUID(),
        team_id: teamId,
        control_id: next.id,
        code_entered: code,
        punched_at: now.toISOString(),
        synced: false,
      },
    };
  }
  for (const c of controls) {
    if ((await hashCode(c.id, code)) === c.code_hash) return { ok: false, reason: 'other' };
  }
  return { ok: false, reason: 'wrong' };
}

/** The penalty of a race downloaded before races had one. */
export const DEFAULT_PENALTY_S = 30;

export const penaltyMs = (errors: number, penaltyS = DEFAULT_PENALTY_S) => errors * penaltyS * 1000;

/** As `mergePunches`: the server wins, the errors not sent yet are kept. */
export function mergeErrors(local: LocalError[], remote: PunchError[]): LocalError[] {
  const byId = new Map(local.filter((e) => !e.synced).map((e) => [e.id, e]));
  for (const e of remote) byId.set(e.id, { ...e, synced: true });
  return [...byId.values()].sort((a, b) => a.entered_at.localeCompare(b.entered_at));
}

export interface Timing {
  startedAt: number | null;
  finishedAt: number | null;
}

export function timing(
  controls: Control[],
  punches: { control_id: string; punched_at: string }[],
): Timing {
  const at = (kind: Control['kind']) => {
    const ids = new Set(controls.filter((c) => c.kind === kind).map((c) => c.id));
    const p = punches.find((x) => ids.has(x.control_id));
    return p ? Date.parse(p.punched_at) : null;
  };
  return { startedAt: at('start'), finishedAt: at('finish') };
}

/** The phone numbers typed in one text, separated by commas. */
export const phoneNumbers = (contact: string): string[] =>
  contact.split(/[,;\n]/).map((n) => n.trim()).filter(Boolean);

export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/**
 * The server is authoritative (team takeover, admin corrections); only the
 * punches not sent yet are kept on top.
 */
export function mergePunches(
  local: LocalPunch[],
  remote: Omit<LocalPunch, 'synced'>[],
): LocalPunch[] {
  const byControl = new Map(local.filter((p) => !p.synced).map((p) => [p.control_id, p]));
  for (const p of remote) byControl.set(p.control_id, { ...p, synced: true });
  return [...byControl.values()].sort((a, b) => a.punched_at.localeCompare(b.punched_at));
}

/**
 * Equivalent courses: same controls, same start, same finish; the order of the
 * intermediate controls is shifted, every other course reversed.
 */
export function equivalentOrders<T>(middle: T[], count: number): T[][] {
  const n = middle.length;
  if (!n) return Array.from({ length: count }, () => []);
  const reversed = [...middle].reverse();
  return Array.from({ length: count }, (_, i) => {
    const source = i % 2 ? reversed : middle;
    const shift = Math.floor((i * n) / count) % n;
    return [...source.slice(shift), ...source.slice(0, shift)];
  });
}
