import type { ModelPayload } from '../contract-types';

export type PostWithRelations = ModelPayload<'Post', {
  include: {
    groups: true;
    owner: true;
    org: true;

    LikedBys: {
      include: {
        user: true,
      },
    },
    Comments: true;
    Categories: true;
    Images: true;
    Files: true;
    Tags: true;
  }
}>;
