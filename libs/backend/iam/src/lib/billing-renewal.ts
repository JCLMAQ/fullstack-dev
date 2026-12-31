import { issue } from './billing-documents';
import { PrismaClientService } from '@db/prisma-client';
import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { allocation } from './seat-allocation';
import { notifyEvent } from './billing-notifications';
import { quote } from './billing';

@Injectable()
export class BillingRenewal implements OnApplicationBootstrap, OnModuleDestroy {
  constructor(private readonly prisma: PrismaClientService) {}
  private timer?: ReturnType<typeof setTimeout>;
  private stopped = false;

  onApplicationBootstrap() {
    const run = async () => {
      try {
        const db = this.prisma.db;
        const due = await db.query(
          db.raw.sql`
          SELECT "companyId" FROM billing."Subscription"
          WHERE ends<=now() AND status IN ('ACTIVE','TRIAL')
        `
            .returnsRow({ companyId: 'pg/text@1' })
            .build(),
        );
        for (const row of due) {
          if (this.stopped) break;
          try {
            await this.renew(row.companyId);
          } catch (error) {
            Logger.error(error, 'Billing renewal');
          }
        }
      } catch (error) {
        Logger.error(error, 'Billing renewal');
      }
      if (!this.stopped) this.timer = setTimeout(run, 60000);
    };
    void run();
  }
  onModuleDestroy() {
    this.stopped = true;
    clearTimeout(this.timer);
  }

  async renew(companyId: string) {
    return this.prisma.db.transaction(async (tx) => {
      const [company] = await tx.query(
        tx.raw.sql`
        SELECT "legalName", status FROM organization."Company" WHERE id=${companyId} FOR UPDATE
      `
          .returnsRow({ legalName: 'pg/text@1', status: 'pg/text@1' })
          .build(),
      );
      const b = tx.orm.billing;
      const sub = await b.Subscription.where({ companyId }).first();
      if (
        !sub ||
        sub.ends > new Date() ||
        !['ACTIVE', 'TRIAL'].includes(sub.status)
      )
        return;
      const licenses = await b.License.where({
        companyId,
        category: 'PAID',
        revokedAt: null,
      }).all();
      const used = licenses.length;
      const pools = allocation(
        sub.seats,
        await tx.orm.organization.Structure.where({ companyId }).all(),
        await b.SeatQuota.where({ companyId }).all(),
        licenses,
        new Date(),
      );
      const scheduled = sub.nextSeats !== null && sub.nextPriceId !== null;
      const price = scheduled
        ? await b.Price.where({ id: sub.nextPriceId! }).first()
        : null;
      const line = price ? quote(null, price, sub.nextSeats!, sub.ends) : null;
      const blocked =
        scheduled &&
        (!line ||
          line.seats < Math.max(used, pools.minimum) ||
          company.status !== 'ACTIVE');
      const action = blocked ? 'RENEWAL_BLOCKED' : line ? 'RENEW' : 'EXPIRE';
      const event = await b.BillingEvent.create({
        companyId,
        actorId: 'system',
        requestId: 'renew:' + sub.revision,
        action,
        detail: JSON.stringify({ line, used }),
      });
      await notifyEvent(tx, event, sub, used);
      const changes = {
        revision: sub.revision + 1,
        nextSeats: null,
        nextPriceId: null,
      };
      if (!line || blocked) {
        await b.Subscription.where({ companyId }).updateAndCount({
          ...changes,
          status: 'EXPIRED',
        });
        return;
      }
      const { priceId, seats, starts, ends, totalCents } = line;
      await b.Subscription.where({ companyId }).updateAndCount({
        ...changes,
        status: 'ACTIVE',
        priceId,
        seats,
        starts,
        ends,
      });
      const invoice = await b.Invoice.create({
        companyId,
        eventId: event.id,
        line: JSON.stringify({ ...company, ...line }),
        totalCents,
      });
      await issue(tx, invoice, event.id);
    });
  }
}
