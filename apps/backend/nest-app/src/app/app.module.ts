import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { GraphQLModule } from '@nestjs/graphql';
import { AddressModule } from '@be/address';
import { AppEmailDomainsModule } from '@be/appEmailDomains';
import { CategoriesModule } from '@be/categories';
import { CommentsModule } from '@be/comments';
import { ConfigParamsModule } from '@be/configParams';
import { DbConfigModule } from '@be/db-config';
import { DictionariesModule } from '@be/dictionaries';
import { AllExceptionsFilter, ExceptionFilterModule } from '@be/exception-filter';
import { FilesModule } from '@be/files';
import { FilesJcmModule } from '@be/files-jcm';
import { GroupsModule } from '@be/groups';
import { IamModule } from '@be/iam';
import { ImagesModule } from '@be/images';
import { LanguagesModule } from '@be/languages';
import { MailsModule } from '@be/mails';
import { OrganizationsModule } from '@be/organizations';
import { OrgDomainsModule } from '@be/orgDomains';
import { OrgEmailsModule } from '@be/orgEmails';
import { OrgEmailUseTosModule } from '@be/orgEmailUseTos';
import { PhonesModule } from '@be/phones';
import { PostLikesModule } from '@be/postLikes';
import { PostsModule } from '@be/posts';
import { ProfilesModule } from '@be/profiles';
import { StoriesModule } from '@be/stories';
import { TagsModule } from '@be/tags';
import { TasksModule } from '@be/tasks';
import { TimeUtilModule, TimeUtilService } from '@be/time-util';
import { TodosModule } from '@be/todos';
import { TranslationsModule } from '@be/translations';
import { UserFollowersModule } from '@be/userFollowers';
import { UsersModule } from '@be/users';
import { WordsModule } from '@be/words';
import { PrismaClientModule } from '@db/prisma-client';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';
import { ClsModule } from 'nestjs-cls';
import { AcceptLanguageResolver, HeaderResolver, I18nJsonLoader, I18nModule, QueryResolver } from 'nestjs-i18n';
import path from 'path';
import { validateEnvironment } from '../config/env.validation';
import { PrismaStudioController } from './prisma-studio.controller';
import { AppController } from './app.controller';
import { AppService } from './app.service';


@Module({
  imports: [
    GraphQLModule.forRoot<ApolloDriverConfig>({
      driver: ApolloDriver,
      autoSchemaFile: true,
      useGlobalPrefix: true,
      playground: false,
      introspection: process.env.NODE_ENV !== 'production' && process.env.RISK_MGT_STAGE !== 'preproduction',
      includeStacktraceInErrorResponses: false,
    }),
    PrismaClientModule,
    DbConfigModule,
    ExceptionFilterModule,

    ConfigModule.forRoot({
      // envFilePath: '../.development.env', // Look for .env file in the main directory and not in the backend directory
      ignoreEnvFile: process.env.RISK_MGT_STAGE === 'preproduction',
      envFilePath: '.env', // Look for .env file in the main directory
      // envFilePath: `.${process.env.NODE_ENV || 'development'}.env`,
      isGlobal: true, // No need to import ConfigModule in each module
      expandVariables: true, // Allow expanded variable = ${VARIABLE_NAME}
      cache: true, // To accelarate the env variables loading
      validate: validateEnvironment, // Utilisation de Zod au lieu de Joi
    }),

    I18nModule.forRoot({
      fallbackLanguage: 'en',
      fallbacks: {
        'en-CA': 'fr',
        'en-*': 'en',
        'fr-*': 'fr',
        pt: 'pt-BR',
      },
      loader: I18nJsonLoader,
      loaderOptions: {
      path: path.join(__dirname, 'assets/i18n/'),
        watch: true,
      },
      resolvers: [
        { use: QueryResolver, options: ['lang', 'locale', 'l'] },
        new HeaderResolver(['x-custom-lang']),
        AcceptLanguageResolver,
      ],
    }),

    MulterModule.registerAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        dest: configService.get<string>('FILES_STORAGE_DEST') || './upload',
        limits: {fileSize: configService.get<number>('FILES_MAX_SIZE') || 2000000}
      }),
      inject: [ConfigService],
    }),

    ClsModule.forRoot({
      // Register the ClsModule and automatically mount the ClsMiddleware
      global: true,
      middleware: {
        mount: true,
        setup: (cls, req) => {
          const userId = req.headers['x-user-id'];
          const userRole = req.headers['x-user-role'] ?? 'USER';
          cls.set(
            'user',
            userId ? { id: Number(userId), role: userRole } : undefined,
          );
        },
      },
      }),
    PrismaClientModule,
    DbConfigModule,
    ExceptionFilterModule,
    TimeUtilModule,
    IamModule,
    AddressModule,
    AppEmailDomainsModule,
    UsersModule,
    TodosModule,
    TasksModule,
    StoriesModule,
    ProfilesModule,
    PostsModule,
    CommentsModule,
    PostLikesModule,

    CategoriesModule,
    CommentsModule,
    ConfigParamsModule,
    FilesModule,
    GroupsModule,
    ImagesModule,
    OrganizationsModule,
    OrgDomainsModule,
    OrgEmailsModule,
    OrgEmailUseTosModule,
    PhonesModule,
    PostLikesModule,
    PostsModule,
    ProfilesModule,
    StoriesModule,
    TagsModule,
    TasksModule,
    TodosModule,
    UserFollowersModule,
    UsersModule,
    FilesJcmModule,
    MailsModule,
    WordsModule,
    TranslationsModule,
    LanguagesModule,
    DictionariesModule,

  ],
  controllers: [AppController, PrismaStudioController],
  providers: [
    AppService,
    TimeUtilService,
    AllExceptionsFilter,
  ],
})
export class AppModule {}
