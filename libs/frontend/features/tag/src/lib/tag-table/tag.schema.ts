import { min, required, schema, validate } from '@angular/forms/signals';
import type { UpdateTagDto } from '../models/tag.models';
export type TagFormData = {
  name: string;
  tagCategoriesId: number | null;
  position: number;
  color: string;
};

export const COLOR_PALETTE: ReadonlyArray<{ label: string; value: string }> = [
  { label: 'Rouge', value: '#ef4444' },
  { label: 'Orange', value: '#f97316' },
  { label: 'Ambre', value: '#f59e0b' },
  { label: 'Vert', value: '#22c55e' },
  { label: 'Sarcelle', value: '#14b8a6' },
  { label: 'Bleu', value: '#3b82f6' },
  { label: 'Indigo', value: '#6366f1' },
  { label: 'Violet', value: '#8b5cf6' },
  { label: 'Rose', value: '#ec4899' },
  { label: 'Ardoise', value: '#64748b' },
];

export const tagSchema = schema<TagFormData>((path) => {
  required(path.name);
  required(path.tagCategoriesId);
  min(path.position, 0);
  validate(path.color, (field) => {
    const value = field.value().trim();
    if (!value) return null;
    const isValid = /^#[0-9a-fA-F]{6}$/.test(value);
    return isValid ? null : { kind: 'pattern', message: 'Format attendu: #RRGGBB' };
  });
});

export const searchSchema = schema<{ search: string }>(() => {
  // La recherche accepte toute chaîne, y compris une valeur vide.
});

export function tagPayload(data: TagFormData, mainTagId: number | null) {
  return {
    name: data.name.trim(),
    tagCategoriesId: Number(data.tagCategoriesId),
    position: Number(data.position ?? 0),
    color: data.color?.trim().toLowerCase() || null,
    mainTagId,
  } satisfies UpdateTagDto;
}

export function emptyTag(): TagFormData {
  return { name: '', tagCategoriesId: null, position: 0, color: '' };
}
