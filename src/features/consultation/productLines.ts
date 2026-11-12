// The salon's own product lines (GET /product-lines): the AI suggests formulas and products only from
// these, and the hand-written analysis offers them as suggestions.
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export interface ProductLine {
  brand: string;
  line: string;
  category: string;
}

export interface SalonProductLines {
  salonId: number;
  lines: ProductLine[];
  categories: string[];
  updatedAt?: string | null;
  updatedBy?: string | null;
}

export const PRODUCT_CATEGORIES = ['COLOR', 'LIGHTENER', 'DEVELOPER', 'BOND_CARE', 'CARE', 'STYLING', 'TEXTURE'];

export const CATEGORY_LABEL: Record<string, string> = {
  COLOR: 'Color', LIGHTENER: 'Lightener', DEVELOPER: 'Developer', BOND_CARE: 'Bond care', CARE: 'Care', STYLING: 'Styling', TEXTURE: 'Texture',
};
export const categoryLabel = (c: string) => CATEGORY_LABEL[c] ?? c.charAt(0) + c.slice(1).toLowerCase().replace(/_/g, ' ');

export const productLinesKey = (salonId: number | null | undefined) => ['consult', 'productLines', salonId ?? 'own'] as const;

export const fetchProductLines = (salonId: number | null | undefined) =>
  api.get<SalonProductLines>(`/product-lines${salonId != null && salonId > 0 ? `?salonId=${salonId}` : ''}`);

export const saveProductLines = (salonId: number, lines: ProductLine[]) => api.put<SalonProductLines>(`/product-lines/${salonId}`, { lines });

/** The consultation salon's lines (empty when none are set or they can't be loaded). */
export function useProductLines(salonId: number | null | undefined): ProductLine[] {
  const q = useQuery({ queryKey: productLinesKey(salonId), queryFn: () => fetchProductLines(salonId), staleTime: 5 * 60_000, retry: 1 });
  return q.data?.lines ?? [];
}

/** "Brand Line" as typed into a product box. */
export const productName = (p: ProductLine) => [p.brand.trim(), p.line.trim()].filter(Boolean).join(' ');
