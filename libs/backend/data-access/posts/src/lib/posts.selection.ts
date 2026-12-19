import type { SelectDto } from '@db/prisma';
import type { GraphQLResolveInfo } from 'graphql';
import { selection } from '@be/common';

const summary = ['id', 'title', 'createdAt'] as const;
const detail = [
  ...summary,
  'content',
  'updatedAt',
  'numSeq',
  'published',
  'isPublic',
  'ownerId',
  'orgId',
  'orderPost',
] as const;
const active = { where: { isDeleted: 0 } };

export function summarySelect(info: GraphQLResolveInfo) {
  return selection(info).scalars(summary);
}

export function detailSelect(info: GraphQLResolveInfo) {
  const root = selection(info);
  const select: SelectDto<'Post'> = root.scalars(detail);
  const owner = root.child('owner');
  const tags = root.child('tags');
  const categories = root.child('categories');
  if (owner)
    select.owner = { select: owner.scalars(['id', 'firstName', 'lastName']) };
  if (tags) select.Tags = { ...active, select: tags.scalars(['id', 'name']) };
  if (categories)
    select.Categories = {
      ...active,
      select: categories.scalars(['id', 'name']),
    };
  const counts = {
    ...(root.has('tagsCount') && { Tags: active }),
    ...(root.has('categoriesCount') && { Categories: active }),
    ...(root.has('commentsCount') && { Comments: active }),
    ...(root.has('likesCount') && { LikedBys: true }),
    ...(root.has('groupsCount') && { groups: active }),
    ...(root.has('imagesCount') && { Images: active }),
    ...(root.has('filesCount') && { Files: active }),
  };
  if (Object.keys(counts).length) select._count = { select: counts };
  return select;
}
