import { selection, viewerId, type ViewerRequest } from '@be/common';
import { DictioEntryType, type SelectDto } from '@db/prisma';
import { BadRequestException } from '@nestjs/common';
import {
  Args,
  Context,
  Field,
  GraphQLISODateTime,
  Info,
  Int,
  ObjectType,
  Query,
  Resolver,
  registerEnumType,
} from '@nestjs/graphql';
import type { GraphQLResolveInfo } from 'graphql';
import { DictionariesService } from './dictionaries.service';

registerEnumType(DictioEntryType, { name: 'DictionaryEntryType' });

@ObjectType()
class DictionaryLanguage {
  @Field(() => Int) id!: number;
  @Field() code!: string;
  @Field() name!: string;
}

@ObjectType()
class DictionaryTranslation {
  @Field(() => Int) id!: number;
  @Field(() => Int) languageId!: number;
  @Field() text!: string;
  @Field(() => String, { nullable: true }) definition!: string | null;
  @Field(() => DictionaryLanguage) language!: DictionaryLanguage;
}

@ObjectType()
class DictionaryWord {
  @Field(() => Int) id!: number;
  @Field() slug!: string;
  @Field(() => DictioEntryType) type!: DictioEntryType;
  @Field(() => GraphQLISODateTime) createdAt!: Date;
  @Field(() => [DictionaryTranslation]) translations!: DictionaryTranslation[];
}

@Resolver()
export class DictionariesResolver {
  constructor(private readonly dictionaries: DictionariesService) {}

  @Query(() => [DictionaryLanguage])
  dictionaryLanguages(
    @Context('req') req: ViewerRequest,
    @Info() info: GraphQLResolveInfo,
  ) {
    viewerId(req);
    return this.dictionaries.dictionaryLanguages(
      selection(info).scalars(['id', 'code', 'name']),
    );
  }

  @Query(() => [DictionaryWord])
  dictionaryWords(
    @Context('req') req: ViewerRequest,
    @Info() info: GraphQLResolveInfo,
    @Args('afterId', { type: () => Int, defaultValue: 0 }) afterId: number,
    @Args('take', { type: () => Int, defaultValue: 100 }) take: number,
  ) {
    viewerId(req);
    if (afterId < 0 || take < 1 || take > 500)
      throw new BadRequestException('Invalid pagination');
    const words = selection(info);
    const select: SelectDto<'Word'> = words.scalars([
      'id',
      'slug',
      'createdAt',
      'type',
    ]);
    const translations = words.child('translations');
    if (translations) {
      const fields: SelectDto<'Translation'> = translations.scalars([
        'id',
        'text',
        'definition',
        'languageId',
      ]);
      const language = translations.child('language');
      if (language)
        fields.language = { select: language.scalars(['id', 'code', 'name']) };
      select.translations = { select: fields };
    }
    return this.dictionaries.dictionaryWords(afterId, take, select);
  }
}
