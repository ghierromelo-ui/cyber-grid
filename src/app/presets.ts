// ─── Module look presets ─────────────────────────────────────────────────────
// A preset saves your card frame (the equipped foil) plus the look every Module
// shows (its finish tier or one of its Forks). Capacity is customModuleSlots,
// raised by Rig Mastery rewards. Presets are part of the profile, so they
// persist with every save (local or cloud).
import { moduleSlotsOf, type LookPreset, type Profile } from './profile';

export const MAX_PRESET_NAME = 24;

/** What the player is wearing now, as a preset. Only Modules showing a Fork are listed. */
export function currentLooks(p: Profile): Record<string, string> {
  const looks: Record<string, string> = {};
  for (const [id, m] of Object.entries(p.collection ?? {})) if (m.show) looks[id] = m.show;
  return looks;
}

export type PresetResult = { profile: Profile; ok: true; preset: LookPreset } | { profile: Profile; ok: false; error: string };

/** Save the current looks as a new preset, or overwrite `replaceId`. */
export function savePreset(p: Profile, name: string, replaceId?: string): PresetResult {
  const list = p.lookPresets ?? [];
  const clean = name.trim().slice(0, MAX_PRESET_NAME) || `Look ${list.length + 1}`;
  const preset: LookPreset = { id: replaceId ?? `lp-${list.length}-${Date.now().toString(36)}`, name: clean, foil: p.equipped?.foil, looks: currentLooks(p) };
  if (replaceId) {
    if (!list.some((x) => x.id === replaceId)) return { profile: p, ok: false, error: 'That preset is gone.' };
    return { profile: { ...p, lookPresets: list.map((x) => (x.id === replaceId ? preset : x)) }, ok: true, preset };
  }
  if (list.length >= moduleSlotsOf(p)) return { profile: p, ok: false, error: `All ${moduleSlotsOf(p)} look slots are full. Overwrite one, or earn more on a Rig Mastery track.` };
  return { profile: { ...p, lookPresets: [...list, preset] }, ok: true, preset };
}

/**
 * Wear a preset. Looks you no longer own (a Fork rerolled away, a foil not
 * owned) are skipped, so a preset can never grant anything.
 */
export function applyPreset(p: Profile, id: string): { profile: Profile; ok: boolean; skipped: number } {
  const preset = p.lookPresets?.find((x) => x.id === id);
  if (!preset) return { profile: p, ok: false, skipped: 0 };
  let skipped = 0;
  const collection = { ...(p.collection ?? {}) };
  for (const [mid, m] of Object.entries(collection)) {
    const want = preset.looks[mid];
    if (want && !m.forks?.includes(want)) { skipped++; continue; }
    if ((m.show ?? '') !== (want ?? '')) collection[mid] = { ...m, show: want };
  }
  for (const mid of Object.keys(preset.looks)) if (!collection[mid]) skipped++;
  let equipped = p.equipped;
  if (preset.foil !== p.equipped?.foil) {
    if (!preset.foil || p.owned?.[preset.foil]) equipped = { ...(p.equipped ?? {}), foil: preset.foil };
    else skipped++;
  }
  return { profile: { ...p, collection, equipped }, ok: true, skipped };
}

export const deletePreset = (p: Profile, id: string): Profile => ({ ...p, lookPresets: (p.lookPresets ?? []).filter((x) => x.id !== id) });
