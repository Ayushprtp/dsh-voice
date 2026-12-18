/**
 * Maya patch A4: owner speaker profile on disk — embeddings only, never audio.
 * File: `voice-mode.speaker.json` next to the settings file (dsh home), mode 0600, atomic write.
 * A profile made with another model (or a corrupt file) is ignored: the user must re-enrol.
 */
import { chmod, mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { SpeakerProfile } from './speaker-verify.ts'

export const SPEAKER_PROFILE_FILE_NAME = 'voice-mode.speaker.json'

export function speakerProfilePath(settingsFile: string): string {
  return join(dirname(settingsFile), SPEAKER_PROFILE_FILE_NAME)
}

const finiteVec = (v: unknown, dim: number): v is number[] =>
  Array.isArray(v) && v.length === dim && v.every((x) => typeof x === 'number' && Number.isFinite(x))

/** Parse + validate; null when missing, corrupt, or made with a different model. */
export async function readSpeakerProfile(file: string, model: string): Promise<SpeakerProfile | null> {
  let raw: string
  try {
    raw = await readFile(file, 'utf8')
  } catch {
    return null
  }
  try {
    const p = JSON.parse(raw) as Partial<SpeakerProfile>
    if (!p || typeof p !== 'object' || p.v !== 1 || p.model !== model) return null
    const dim = p.dim
    if (typeof dim !== 'number' || !Number.isInteger(dim) || dim <= 0 || dim > 4096) return null
    if (!finiteVec(p.owner, dim)) return null
    const samples = Array.isArray(p.samples) ? p.samples.filter((s) => finiteVec(s, dim)) : []
    return { v: 1, model, dim, owner: p.owner, samples, enrolledAt: typeof p.enrolledAt === 'number' ? p.enrolledAt : 0 }
  } catch {
    return null
  }
}

const round = (v: ArrayLike<number>): number[] => Array.from(v, (x) => Math.round(x * 1e6) / 1e6)

/** Atomic write (tmp + rename), 0600. Only numbers are written — there is no audio field to fill. */
export async function writeSpeakerProfile(file: string, p: { model: string; owner: ArrayLike<number>; samples: readonly ArrayLike<number>[]; enrolledAt: number }): Promise<SpeakerProfile> {
  const profile: SpeakerProfile = { v: 1, model: p.model, dim: p.owner.length, owner: round(p.owner), samples: p.samples.map(round), enrolledAt: p.enrolledAt }
  await mkdir(dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`
  try {
    await writeFile(tmp, JSON.stringify(profile) + '\n', { encoding: 'utf8', mode: 0o600 })
    try {
      await chmod(tmp, 0o600)
    } catch {
      // platforms without chmod
    }
    await rename(tmp, file)
  } catch (e) {
    try {
      await unlink(tmp)
    } catch {
      // ignore
    }
    throw e
  }
  return profile
}

/** Delete the profile; true if a file was removed. */
export async function deleteSpeakerProfile(file: string): Promise<boolean> {
  try {
    await unlink(file)
    return true
  } catch {
    return false
  }
}
