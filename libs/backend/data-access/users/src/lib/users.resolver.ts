import { selection, viewerId, type ViewerRequest } from '@be/common';
import type { SelectDto } from '@db/prisma';
import {
  Context,
  Field,
  ID,
  Info,
  ObjectType,
  Query,
  Resolver,
} from '@nestjs/graphql';
import type { GraphQLResolveInfo } from 'graphql';
import { UsersService } from './users.service';

@ObjectType()
class ViewerOrganization {
  @Field(() => ID) id!: string;
  @Field() name!: string;
  @Field(() => String, { nullable: true }) description!: string | null;
}

@ObjectType()
class Viewer {
  @Field(() => ID) id!: string;
  @Field(() => String, { nullable: true }) firstName!: string | null;
  @Field(() => String, { nullable: true }) lastName!: string | null;
  @Field(() => String, { nullable: true }) nickName!: string | null;
  @Field(() => [ViewerOrganization]) organizations!: ViewerOrganization[];
}

@Resolver()
export class UsersResolver {
  constructor(private readonly users: UsersService) {}

  @Query(() => Viewer, { nullable: true })
  viewer(@Context('req') req: ViewerRequest, @Info() info: GraphQLResolveInfo) {
    const id = viewerId(req);
    const root = selection(info);
    const select: SelectDto<'User'> = root.scalars([
      'id',
      'firstName',
      'lastName',
      'nickName',
    ]);
    const organizations = root.child('organizations');
    if (organizations) {
      select.Orgs = {
        where: { isDeleted: 0 },
        orderBy: { name: 'asc' },
        select: organizations.scalars(['id', 'name', 'description']),
      };
    }
    return this.users.viewer(id, select);
  }
}
