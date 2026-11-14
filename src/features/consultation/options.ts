// Choice lists for steps 01-06. An admin can change them (GET /consultation-options); the lists below
// are the built-in ones, used until the server answers or when it can't be reached.
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export interface OptionItem {
  label: string;
  risk?: string | null;
  desc?: string | null;
}

export interface OptionList {
  key: string;
  title: string;
  step: number;
  audience: 'all' | 'women' | 'men';
  withRisk: boolean;
  items: OptionItem[];
}

const L = (...labels: string[]): OptionItem[] => labels.map((label) => ({ label }));

// Choices the safety rules read. The server keeps these exact words (they can't be renamed there).
export const FINISH_AIR = 'Natural / air-dried finish';
export const FINISH_HEAT = 'Styled with heat (blowout, curls or straightened)';
export const FINISH_WET = 'Wet set or roller set';
export const DAMAGE_MODERATE = 'Moderate (breakage or weak elasticity)';
export const DAMAGE_SEVERE = 'Severe (gummy or snapping strands)';
export const AIR_DRY_ONLY = 'Air Dry Only (Heat-free)';

// Color plan (step 06): the test-piece rules read these exact words (locked on the server).
export const PAST_BOX_DYE = 'Box dye';
export const PAST_HENNA = 'Henna or metallic dye';
export const PAST_LIGHTENED = 'Previously lightened';
export const COND_POROUS = 'Porous';
export const COND_DAMAGED = 'Damaged';
/** Hair integrity (step 06): the zone may not take more chemical work. */
export const COND_OVER_PROCESSED = 'Over-processed';
export const COND_FRAGILE = 'Fragile (breakage risk)';
export const TP_AS_EXPECTED = 'Lifted as expected';
export const TP_UNEVEN = 'Uneven lift';
export const TP_DAMAGE = 'Damage or breakage';
export const TP_REACTION = 'Skin or scalp reaction';
/** The standard method: three zones, roots first (scalp heat makes color develop faster there). */
export const DEFAULT_ZONE_NAMES = ['Zone 1 · Roots (first inch from the scalp)', 'Zone 2 · Mid-lengths', 'Zone 3 · Ends'];
/** The first three zone names from the admin's list, or the standard names when the list is shorter. */
export const zoneNamesFrom = (list: string[]) => {
  const l = list.map((x) => x.trim()).filter(Boolean);
  return l.length >= 3 ? l.slice(0, 3) : DEFAULT_ZONE_NAMES;
};

export const DEFAULT_OPTIONS = {
  'intake.languages': L('English', 'Hindi', 'Spanish', 'French'),
  'vision.loves.women': L('Natural wave pattern', 'Healthy roots', 'Current length', 'Natural thickness', 'Hairline shape'),
  'vision.loves.men': L('Natural hairline', 'Thick crown density', 'Beard connection', 'Natural texture/wave', 'Jawline contour'),
  'vision.vibes.women': L('Soft', 'Effortless', 'Polished', 'Voluminous', 'Sleek & Chic', 'Bold & Edgy'),
  'vision.vibes.men': L('Sharp & Crisp', 'Executive Clean', 'Textured & Casual', 'Low Maintenance', 'Rugged & Defined', 'Modern Street'),
  'vision.dealbreakers.women': L('No high-maintenance bleaching', 'No short choppy layers', 'No daily styling requirement', 'No thinning shears', 'No warm brassy tones'),
  'vision.dealbreakers.men': L('No high skin fades', 'No thinning on crown', 'No harsh square hairline', 'No beard length reduction', 'No greasy product finish'),
  'vision.fades': L('Low Taper', 'Mid Fade', 'Skin / Bald Fade', 'Drop Fade', 'Classic Scissor Cut'),
  'vision.beards': L('Clean Shaven', 'Heavy Stubble', 'Boxed Full Beard', 'Faded Beard', 'Goatee & Mustache', 'Beard Sculpt & Lineup'),
  'inspiration.likes.women': L('Face Framing', 'Caramel Tone', 'Soft Volume', 'Blended Roots', 'Glossy Finish', 'Curtain Fringe'),
  'inspiration.likes.men': L('Clean Skin Fade', 'Textured Crop', 'Beard Blending', 'Natural Hairline', 'Matte Finish', 'Tapered Neckline'),
  'inspiration.dislikes.women': L('Ashy Grey', 'Wispy Bangs', 'Blunt Ends', 'Choppy Layers', 'High Maintenance'),
  'inspiration.dislikes.men': L('Sharp Square Lineup', 'Thinning Crown Exposure', 'Overly High Fade', 'Patchy Cheeks', 'Greasy Finish'),
  'lifestyle.men.hairLength': L('Short Fade / Taper', 'Medium Texture / Crop', 'Long Hair / Man Bun'),
  'lifestyle.men.manBunFrequency': L('Daily', 'Workouts only', 'Occasionally'),
  'lifestyle.men.washFrequency': L('Daily Shampoo Wash', '2-3x / week (Balanced)', 'Water Only / Co-Wash'),
  'lifestyle.men.sweatFrequency': L('Daily Heavy Sweat (Gym/Run)', '2-3x / week Active', 'Light / Rare'),
  'lifestyle.men.capHelmet': L('Daily Motorcycle / Sports Cap', 'Occasionally Outdoors', 'Never / Rare'),
  'lifestyle.men.stylingProduct': L('Matte Clay', 'Pomade / High Shine', 'Texture Paste / Powder', 'Beard Oil Only', 'No Product'),
  'lifestyle.men.beardRoutine': L('Full Beard Grooming', 'Short Stubble Care', 'Clean Shaved (Razor Care)', 'No Facial Hair'),
  'lifestyle.women.ponytailFrequency': L('Daily', '2-3x / week', 'Rarely / Special Occasions', 'Never'),
  'lifestyle.women.ponytailHeight': L('High Crown', 'Mid-Height', 'Low Nape'),
  'lifestyle.women.heatTools': L('Daily Flat Iron / Curling Wand', 'Blow Dryer 2-3x / week', 'Occasional Styling Only', 'Air Dry Only (Heat-free)'),
  'lifestyle.women.washCadence': L('Daily Wash', 'Every 2-3 Days', 'Once Weekly'),
  'history.treatments': [
    { label: 'Box Dark Dye (6-12 months ago)', risk: 'Critical', desc: 'Contains heavy metallic dyes; lift resistant; causes horizontal brass banding' },
    { label: 'Balayage / Bleach Highlights (Past year)', risk: 'Medium', desc: 'Pre-lightened mid-shaft and ends; requires low-developer overlapping protection' },
    { label: 'Keratin / Amino Smoothing Treatment', risk: 'Low', desc: 'Protein seal on cuticle; can resist semi-permanent gloss penetration' },
    { label: 'Henna or Herbal Plant Compound', risk: 'Critical', desc: 'Metallic salts react violently with alkaline persulfates; smoke & melting risk' },
    { label: 'Permanent Wave / Chemical Perm', risk: 'High', desc: 'Altered cystine bonds; fragile elasticity under tension or heat' },
    { label: 'Chemical Relaxer / Japanese Straightening', risk: 'Critical', desc: 'Sodium hydroxide or thioglycolate bonds; high risk of chemical shear if bleached' },
    { label: 'Virgin Hair (Zero Chemical History)', risk: 'Safe', desc: 'Intact cuticle and natural cortex; predictable lift and processing time' },
  ],
  'inspiration.finish': L(FINISH_AIR, FINISH_HEAT, FINISH_WET),
  'men.fadeHeight': L('Low', 'Mid', 'High'),
  'men.fadeStart': L('At the hairline (skin)', 'Just above the ear', 'At the temple', 'Below the crown'),
  'men.neckline': L('Tapered', 'Blocked (squared)', 'Rounded'),
  'men.guards': L('0 (skin)', '0.5', '1', '1.5', '2', '3', '4', '5', '6', '7', '8', 'Scissor only'),
  'texture.curlPattern': L('Straight (Type 1)', 'Wavy (2A to 2C)', 'Curly (3A to 3C)', 'Coily (4A to 4C)'),
  'texture.damage': L('Healthy', 'Mild (some dryness or split ends)', DAMAGE_MODERATE, DAMAGE_SEVERE),
  'texture.heatHistory': L('Rarely uses heat', 'Heat styles weekly', 'Heat styles daily', 'Recent heat damage'),
  'color.zoneNames': L(...DEFAULT_ZONE_NAMES),
  'color.pastColor': L('Virgin (never colored)', 'Previously colored', PAST_LIGHTENED, PAST_BOX_DYE, PAST_HENNA),
  'color.condition': L('Healthy', 'Dry', COND_POROUS, COND_DAMAGED, COND_OVER_PROCESSED, COND_FRAGILE),
  'color.developer': L('10 vol', '20 vol', '30 vol', '40 vol'),
  'color.applicationOrder': L('Roots, then mid-lengths, then ends', 'Mid-lengths and ends first, roots last', 'Mid-lengths, then ends, then roots'),
  'color.testPieceResult': L(TP_AS_EXPECTED, TP_UNEVEN, TP_DAMAGE, TP_REACTION),
  'assessment.porosity': L('Low (Resistant)', 'Medium (Balanced)', 'High (Porous / Over-processed)'),
  'assessment.density': L('Fine (Fragile)', 'Medium (Average)', 'Coarse (Heavy / Thick)'),
  'assessment.scalp': L('Healthy / Normal', 'Sensitive / Reactive', 'Flaking / Dry', 'Oily'),
} satisfies Record<string, OptionItem[]>;

export type OptionKey = keyof typeof DEFAULT_OPTIONS;

/** The man-bun questions in step 04 depend on this exact choice (it can't be renamed on the server). */
export const MAN_BUN = 'Long Hair / Man Bun';

/** Lists from the server (kept for a while), with the built-in lists as fallback. */
export function useConsultOptions() {
  const q = useQuery({
    queryKey: ['consult', 'options'],
    queryFn: () => api.get<{ lists: OptionList[] }>('/consultation-options'),
    staleTime: 10 * 60_000,
    gcTime: 60 * 60_000,
    retry: 1,
  });
  return useMemo(() => {
    const byKey = new Map((q.data?.lists ?? []).map((l) => [l.key, l]));
    const items = (key: OptionKey, fallback: OptionItem[] = DEFAULT_OPTIONS[key]): OptionItem[] => {
      const list = byKey.get(key)?.items?.filter((i) => i && typeof i.label === 'string' && i.label.trim());
      return list && list.length ? list : fallback;
    };
    const labels = (key: OptionKey, fallback?: string[]): string[] => items(key, fallback?.map((label) => ({ label }))).map((i) => i.label);
    return { items, labels };
  }, [q.data]);
}

/** Options plus any chosen value that is no longer in the list, so an earlier answer never disappears. */
export function withChosen(options: string[], chosen: string | string[], alsoKnown: string[] = []): string[] {
  const picked = (Array.isArray(chosen) ? chosen : [chosen]).filter((v) => v && v.trim());
  const extra = picked.filter((v) => !options.includes(v) && !alsoKnown.includes(v));
  return extra.length ? [...options, ...extra] : options;
}
