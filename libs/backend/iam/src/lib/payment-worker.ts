import {
  Controller,
  Headers,
  HttpCode,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
  Post,
  Req,
} from '@nestjs/common';
import { PrismaClientService } from '@db/prisma-client';
import { Public } from './authorization/decorators/public.decorator';
import { lockCompany, reconcileDebt, syncAttempt } from './billing-payments';
import { paymentMode, verifyEvent } from './stripe-sandbox';

@Controller('billing/stripe-test')
export class PaymentWebhook {
  constructor(private readonly prisma: PrismaClientService) {}
  @Post('webhook')
  @Public()
  @HttpCode(200)
  async webhook(
    @Req() req: { rawBody: Buffer },
    @Headers('stripe-signature') signature: string,
  ) {
    const event = verifyEvent(req.rawBody, signature);
    if (
      event.attemptId &&
      /^(checkout\.session|refund|payment_intent)\./.test(event.type)
    ) {
      const db = this.prisma.db;
      const a = await db.orm.billing.PaymentAttempt.where({
        id: event.attemptId,
        provider: 'STRIPE_TEST',
      }).first();
      // A signed notification triggers a fresh provider lookup. Never trust a
      // browser redirect or use an out-of-order payload as the ledger state.
      if (a?.providerId && a.status === 'PENDING')
        await syncAttempt(db, a, event.id);
    }
    return { received: true };
  }
}

@Injectable()
export class PaymentWorker implements OnApplicationBootstrap, OnModuleDestroy {
  constructor(private readonly prisma: PrismaClientService) {}
  private stopped = false;
  private timer?: ReturnType<typeof setTimeout>;
  onModuleDestroy() {
    this.stopped = true;
    clearTimeout(this.timer);
  }
  onApplicationBootstrap() {
    if (paymentMode() === 'OFF') return;
    const run = async () => {
      try {
        await this.runOnce();
      } catch {
        Logger.error(
          'Échec du rapprochement des paiements de test.',
          'Billing',
        );
      }
      if (!this.stopped) this.timer = setTimeout(run, 60000);
    };
    void run();
  }
  async runOnce() {
    const db = this.prisma.db;
    const mode = paymentMode();
    if (mode === 'OFF') return;
    const companies = await db.query(
      db.raw.sql`
      SELECT "companyId" FROM billing."Subscription" WHERE "graceDays" IS NOT NULL AND (status='ACTIVE' OR "collectionHold")
   `
        .returnsRow({ companyId: 'pg/text@1' })
        .build(),
    );
    for (const { companyId } of companies) {
      if (this.stopped) return;
      try {
        await db.transaction(async (tx) => {
          await lockCompany(tx, companyId);
          await reconcileDebt(tx, companyId);
        });
      } catch {
        Logger.warn(
          'Vérification des échéances à reprendre pour ' + companyId,
          'Billing',
        );
      }
    }
    if (mode !== 'STRIPE_TEST') return;
    const pending = await db.orm.billing.PaymentAttempt.where({
      status: 'PENDING',
      provider: 'STRIPE_TEST',
    }).all();
    for (const a of pending) {
      if (this.stopped) return;
      if (Date.now() - a.updatedAt.getTime() < 30000) continue;
      try {
        await syncAttempt(db, a);
      } catch {
        Logger.warn('Rapprochement à reprendre pour ' + a.id, 'Billing');
      }
    }
  }
}
