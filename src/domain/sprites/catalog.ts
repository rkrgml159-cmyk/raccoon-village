import speciesJson from '../../../data/sprites/species.json'
import forestJson from '../../../data/scenes/forest.json'
import traitsJson from '../../../data/behavior/traits.json'
import thoughtsJson from '../../../data/dialogue/thoughts.json'
import forbiddenJson from '../../../data/dialogue/forbidden.json'
import uiJson from '../../../data/ui.json'
import relicsJson from '../../../data/story/relics.json'
import relicTextJson from '../../../data/dialogue/relics.json'
import storyJson from '../../../data/dialogue/story.json'
import subtitlesJson from '../../../data/dialogue/subtitles.json'
import economyJson from '../../../data/economy.json'
import artifactsJson from '../../../data/artifacts.json'
import { validateRules } from '../economy/Rules'
import { validateArtifactSprite, type ArtifactSprite } from '../homestead/ArtifactSprite'
import { validateIcon, type IconDef } from './Icon'
import { validateSkin, type SkinDef } from '../skins/Skins'
import { validateRelics, validateRelicText, validateStoryText } from '../story/RelicData'
import { validateSubtitles } from '../speech/Subtitles'
import { validateThoughts } from '../speech/Thoughts'
import { validateTraitTable, type TraitTable } from '../mind/Traits'
import type { PartDef, RigDef, SceneDef, SpeciesDef, TileDef } from './types'

/** Keys are file basenames without `.json`. */
function byBasename<T>(modules: Record<string, T>): Record<string, T> {
  const out: Record<string, T> = {}
  for (const [path, mod] of Object.entries(modules)) {
    const name = path.slice(path.lastIndexOf('/') + 1).replace(/\.json$/, '')
    out[name] = mod
  }
  return out
}

export const RIGS: Record<string, RigDef> = byBasename(
  import.meta.glob<RigDef>('../../../data/sprites/rigs/*.json', { eager: true, import: 'default' }),
)

export const PARTS: Record<string, PartDef> = byBasename(
  import.meta.glob<PartDef>('../../../data/sprites/parts/*.json', {
    eager: true,
    import: 'default',
  }),
)

export const SPECIES = speciesJson as unknown as Record<string, SpeciesDef>

export const TILES: Record<string, TileDef> = byBasename(
  import.meta.glob<TileDef>('../../../data/sprites/tiles/*.json', {
    eager: true,
    import: 'default',
  }),
)

export const FOREST = forestJson as unknown as SceneDef

export const BEHAVIOR_TRAITS: TraitTable = validateTraitTable(traitsJson)

export const FORBIDDEN: string[] = forbiddenJson as string[]

export const THOUGHTS = validateThoughts(thoughtsJson, FORBIDDEN)

export const RELICS = validateRelics(relicsJson)

export const RELIC_TEXT = validateRelicText(
  relicTextJson,
  RELICS.map((r) => r.id),
  FORBIDDEN,
)

export const STORY_TEXT = validateStoryText(storyJson, FORBIDDEN)

export const SUBTITLES = validateSubtitles(subtitlesJson, FORBIDDEN)

export const UI = uiJson as {
  soundOn: string
  icons: Record<string, string>
  relationMarks: Record<string, string>
}

export const ECONOMY = validateRules(economyJson, artifactsJson)

export const ARTIFACT_DEFS = ECONOMY.artifacts

function validatedAll<T>(
  modules: Record<string, unknown>,
  validate: (d: unknown) => T,
): Record<string, T> {
  const out: Record<string, T> = {}
  for (const [name, def] of Object.entries(byBasename(modules))) out[name] = validate(def)
  return out
}

export const ARTIFACT_SPRITES: Record<string, ArtifactSprite> = validatedAll(
  import.meta.glob('../../../data/sprites/artifacts/*.json', { eager: true, import: 'default' }),
  validateArtifactSprite,
)

export const UI_ICONS: Record<string, IconDef> = validatedAll(
  import.meta.glob('../../../data/sprites/ui/*.json', { eager: true, import: 'default' }),
  validateIcon,
)

export const SKINS: Record<string, SkinDef> = validatedAll(
  import.meta.glob('../../../data/sprites/skins/*.json', { eager: true, import: 'default' }),
  (d) => validateSkin(d, RIGS),
)
