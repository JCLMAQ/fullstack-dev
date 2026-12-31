import { ActiveUser, ActiveUserData } from '@be/common';
import { MailsService } from '@be/mails';
import { PrismaClientService } from '@db/prisma-client';
import {
  Controller,
  Get,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
  OnModuleDestroy,
  Param,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { audience, deadlines, emailEnabled } from './billing-notifications';

@Controller('billing/notifications')
export class BillingInbox {
  constructor(private readonly prisma: PrismaClientService) {}

  @Get()
  async list(@ActiveUser() user: ActiveUserData) {
    if (!user?.sub) throw new UnauthorizedException();
    const db = this.prisma.db;
    const people = await audience(db, '', user.sub);
    const items = [];
    for (const [membershipId, person] of people) {
      const rows = await db.orm.billing.BillingNotification.where({
        membershipId,
      })
        .orderBy((n) => n.createdAt.desc())
        .all();
      for (const n of rows)
        if (person.permissions.has(n.permission)) {
          items.push({
            id: n.id,
            company: person.company,
            message: n.message,
            createdAt: n.createdAt,
            readAt: n.readAt,
          });
        }
    }
    items.sort((a, b) => +b.createdAt - +a.createdAt);
    return items;
  }

  @Post(':id/read')
  async read(@ActiveUser() user: ActiveUserData, @Param('id') id: string) {
    if (!user?.sub) throw new UnauthorizedException();
    const db = this.prisma.db;
    const people = await audience(db, '', user.sub);
    const row = await db.orm.billing.BillingNotification.where({ id }).first();
    if (!row || !people.get(row.membershipId)?.permissions.has(row.permission))
      throw new NotFoundException();
    if (!row.readAt)
      await db.orm.billing.BillingNotification.where({
        id,
        readAt: null,
      }).updateAndCount({ readAt: new Date() });
    return { id };
  }
}

@Injectable()
export class BillingAlerts implements OnApplicationBootstrap, OnModuleDestroy {
  constructor(
    private readonly prisma: PrismaClientService,
    private readonly mail: MailsService,
  ) {}
  private timer?: ReturnType<typeof setTimeout>;
  private stopped = false;
  onApplicationBootstrap() {
    let nextCheck = 0;
    const run = async () => {
      try {
        if (Date.now() >= nextCheck) {
          await deadlines(this.prisma.db);
          nextCheck = Date.now() + 15 * 60000;
        }
      } catch (error) {
        Logger.error(error, 'Rappels de facturation');
      }
      try {
        if (emailEnabled() && !this.stopped) await this.dispatch();
      } catch (error) {
        Logger.error(error, 'Courriels de facturation');
      }
      if (!this.stopped) this.timer = setTimeout(run, 60000);
    };
    void run();
  }
  onModuleDestroy() {
    this.stopped = true;
    clearTimeout(this.timer);
  }

  async dispatch() {
    if (!emailEnabled()) return;
    const db = this.prisma.db;
    for (let i = 0; i < 50 && !this.stopped; i++) {
      // Claim a single message; an interrupted worker leaves a time-limited lease.
      const [job] = await db.query(
        db.raw.sql`
       UPDATE billing."BillingNotification" SET attempts=attempts+1,
         "sendAfter"=CASE WHEN attempts<4 THEN now()+interval '10 minutes' END
       WHERE id=(SELECT id FROM billing."BillingNotification"
         WHERE "sendAfter"<=now() AND "sentAt" IS NULL AND attempts<5
         ORDER BY "sendAfter" LIMIT 1 FOR UPDATE SKIP LOCKED)
       RETURNING id,"companyId","membershipId",permission,message
     `
          .returnsRow({
            id: 'pg/text@1',
            companyId: 'pg/text@1',
            membershipId: 'pg/text@1',
            permission: 'pg/text@1',
            message: 'pg/text@1',
          })
          .build(),
      );
      if (!job) return;
      const person = (await audience(db, job.companyId)).get(job.membershipId);
      const row = db.orm.billing.BillingNotification.where({ id: job.id });
      if (!person?.permissions.has(job.permission)) {
        await row.updateAndCount({ sendAfter: null });
        continue;
      }
      try {
        await this.mail.sendBillingNotification(
          person.email,
          person.company,
          job.message,
          job.id,
        );
        await row.updateAndCount({ sentAt: new Date(), sendAfter: null });
      } catch {
        Logger.warn('Échec de remise du courriel ' + job.id, 'Facturation');
      }
    }
  }
}
