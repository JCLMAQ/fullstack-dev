import { viewerId, type ViewerRequest } from '@be/common';
import { BadRequestException } from '@nestjs/common';
import {
  Args,
  Context,
  Field,
  GraphQLISODateTime,
  ID,
  Int,
  Info,
  ObjectType,
  Query,
  Resolver,
} from '@nestjs/graphql';
import type { GraphQLResolveInfo } from 'graphql';
import { detailSelect, summarySelect } from './posts.selection';
import { PostsService } from './posts.service';

@ObjectType()
class PostOwner {
  @Field(() => ID) id!: string;
  @Field(() => String, { nullable: true }) firstName!: string | null;
  @Field(() => String, { nullable: true }) lastName!: string | null;
}

@ObjectType()
class PostLabel {
  @Field(() => ID) id!: string | number;
  @Field() name!: string;
}

@ObjectType()
class PostSummary {
  @Field(() => ID) id!: string;
  @Field() title!: string;
  @Field(() => GraphQLISODateTime) createdAt!: Date;
}

@ObjectType('Post')
class PostDetail extends PostSummary {
  @Field(() => Int) numSeq!: number;
  @Field(() => GraphQLISODateTime) updatedAt!: Date;
  @Field(() => String, { nullable: true }) content!: string | null;
  @Field(() => Int, { nullable: true }) orderPost!: number | null;
  @Field(() => ID, { nullable: true }) orgId!: string | null;
  @Field(() => ID) ownerId!: string;
  @Field() isPublic!: boolean;
  @Field() published!: boolean;
  @Field(() => PostOwner) owner!: PostOwner;
  @Field(() => [PostLabel]) tags!: PostLabel[];
  @Field(() => [PostLabel]) categories!: PostLabel[];
  @Field(() => Int) tagsCount!: number;
  @Field(() => Int) categoriesCount!: number;
  @Field(() => Int) commentsCount!: number;
  @Field(() => Int) groupsCount!: number;
  @Field(() => Int) imagesCount!: number;
  @Field(() => Int) filesCount!: number;
  @Field(() => Int) likesCount!: number;
}

@Resolver()
export class PostsResolver {
  constructor(private readonly service: PostsService) {}

  @Query(() => [PostSummary])
  posts(
    @Context('req') req: ViewerRequest,
    @Args('take', { type: () => Int, defaultValue: 20 }) take: number,
    @Args('skip', { type: () => Int, defaultValue: 0 }) skip: number,
    @Info() info: GraphQLResolveInfo,
  ) {
    if (take < 1 || take > 100 || skip < 0)
      throw new BadRequestException('Invalid pagination');
    return this.service.postSummaries(
      viewerId(req),
      take,
      skip,
      summarySelect(info),
    );
  }

  @Query(() => PostDetail, { nullable: true })
  post(
    @Context('req') req: ViewerRequest,
    @Args('id', { type: () => ID }) id: string,
    @Info() info: GraphQLResolveInfo,
  ) {
    return this.service.postDetail(viewerId(req), id, detailSelect(info));
  }
}
