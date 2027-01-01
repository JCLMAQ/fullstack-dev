import { DiscoveryController } from './discovery.controller';
import { CompanyBrandingController } from './company-branding.controller';
import { CompaniesController } from './companies.controller';
import { PaymentWorker,PaymentWebhook } from './payment-worker';
import { BillingAlerts, BillingInbox } from './billing-inbox';
import { BillingRenewal } from './billing-renewal';
import { BillingController } from './billing.controller';
import { CompanyAccessGuard } from './authorization/company-access';
import { AccessSessionService } from './authentication/access-session.service';
import { BcryptService, CommonModule, HashingService } from '@be/common';
import jwtConfig from '@be/jwtconfig';
import { PrismaClientModule } from '@db/prisma-client';
import { Logger, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { AccountValidationService } from './authentication/account-validation/account-validation.service';
import { ApiKeysRepository } from './authentication/api-keys/api-key.repository';
import { ApiKeysService } from './authentication/api-keys/api-keys.service';
import { AuthenticationController } from './authentication/authentication.controller';
import { AuthenticationService } from './authentication/authentication.service';
import { AccessTokenGuard } from './authentication/guards/access-token/access-token.guard';
import { ApiKeyGuard } from './authentication/guards/api-key/api-key.guard';
import { AuthenticationGuard } from './authentication/guards/authentication/authentication.guard';
import { OtpAuthenticationService } from './authentication/otp-authentication/otp-authentication.service';
import { PasswordResetService } from './authentication/password-reset/password-reset.service';
import { RefreshTokenIdsStorage } from './authentication/refresh-token-ids.storage/refresh-token-ids.storage';
import { RefreshTokenIdsStorageService } from './authentication/refresh-token-ids.storage/refresh-token-ids.storage.service';
import { UserProfileService } from './authentication/user-profile/user-profile.service';
import { IsLanguageCodeExistsConstraint } from './authentication/validators/is-language-code-exists.validator';
import { PermissionsGuard } from './authorization/guards/permissions/permissions.guard';
import { PoliciesGuard } from './authorization/guards/polycies/policies.guard';
import { RolesGuard } from './authorization/guards/roles/roles.guard';
import { PolicyHandlerStorage } from './authorization/policies/policy-handlers.storage';
import { AvatarBase64Controller } from './avatar/avatar-base64.controller';
import { AvatarBase64Service } from './avatar/avatar-base64.service';
import { UploadController } from './upload/upload.controller';
// import { BcryptService } from './hashing/bcrypt.service';
// import { HashingService } from './hashing/hashing.service';

@Module({
  imports: [
    // UsersModule,
    PrismaClientModule,
    JwtModule.registerAsync(jwtConfig.asProvider()),
    ConfigModule.forFeature(jwtConfig),
    CommonModule,
  ],


  controllers: [
    BillingController,
    CompaniesController,
    DiscoveryController,
    CompanyBrandingController,
    PaymentWebhook,
    BillingInbox,
    AuthenticationController,
    UploadController,
    AvatarBase64Controller
  ],
  providers: [
    BillingRenewal,
    PaymentWorker,
    BillingAlerts,

  {
      provide: HashingService,
      useClass: BcryptService, // 👈
    },

  // All routes need authentication unles mark with @Public
    {
      provide: APP_GUARD,
      useClass: AuthenticationGuard,
    },

    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    {
      provide: APP_GUARD,
      useClass: PermissionsGuard,
    },
    {
      provide: APP_GUARD,
      useClass: PoliciesGuard,
    },
    { provide: APP_GUARD, useClass: CompanyAccessGuard },
    AccessTokenGuard,
    AccessSessionService,
    ApiKeyGuard,
    AuthenticationService,
    ApiKeysService,
    ApiKeysRepository,
    PolicyHandlerStorage,
    RefreshTokenIdsStorageService,
    RefreshTokenIdsStorage,
    OtpAuthenticationService,
    AccountValidationService,
    PasswordResetService,
    UserProfileService,
    AvatarBase64Service,
    Logger,
    IsLanguageCodeExistsConstraint

  ],
  exports: [],
})
export class IamModule {}
