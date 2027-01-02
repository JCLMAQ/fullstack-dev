import { inject, Injectable } from '@angular/core';
import { Apollo } from 'apollo-angular';
import { map } from 'rxjs';
import { PostDetailDocument } from '../services/posts.generated';

@Injectable()
export class PostDetailApi {
  private readonly apollo = inject(Apollo);
  detail(id: string) {
    return this.apollo
      .query({
        query: PostDetailDocument,
        variables: { id },
        fetchPolicy: 'no-cache',
      })
      .pipe(
        map(({ data }) => {
          const post = data?.post;
          return post
            ? {
                ...post,
                createdAt: new Date(post.createdAt),
                updatedAt: new Date(post.updatedAt),
              }
            : null;
        }),
      );
  }
}
