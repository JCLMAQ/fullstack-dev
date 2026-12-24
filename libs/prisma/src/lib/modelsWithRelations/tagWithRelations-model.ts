import type { ModelPayload } from '../contract-types';

export type TagWithRelations = ModelPayload<'TagValue', {
  include: {
    tagCategories: true;
    tagTranslates: {
      include: {
        language: true;
      };
    };
    mainTag: true;
    SubTags: {
      include: {
        tagCategories: true;
        tagTranslates: true;
      };
    };
    Todos: true;
    Tasks: true;
    Groups: true;
    Posts: true;
    Files: true;
  };
}>;
