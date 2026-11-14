import { Sprout } from 'lucide-react';
import { animalFoodIn } from './plantBased';

/** Shown under a nutrition list a stylist edits when an item names an animal food (a reminder; saving still works). */
export function PlantNote({ items }: { items: string[] }) {
  const term = items.map((x) => animalFoodIn(x)).find((t) => t !== null);
  if (!term) return null;
  return (
    <p className="cs-plant-note small" role="status">
      <Sprout size={14} aria-hidden />
      <span>Vela Muse nutrition advice is plant-based. “{term}” comes from animals, so please suggest a plant source instead.</span>
    </p>
  );
}
