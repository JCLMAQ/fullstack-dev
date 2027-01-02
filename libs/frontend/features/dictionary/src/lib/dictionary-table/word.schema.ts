import { required, schema } from '@angular/forms/signals';
import type { CreateWordDto } from '@fe/dictionary-data-access';
export const wordSchema = schema<CreateWordDto>((f) => {
  required(f.slug);
  required(f.type);
});

export const searchSchema = schema<{ search: string }>(() => {
  // La recherche accepte toute chaîne, y compris une valeur vide.
});
