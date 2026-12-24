import { Phone, PhoneType, Prisma } from '@db/prisma';
import {
  createData,
  whereDto,
  uniqueWhere,
  PrismaClientService,
  projectFields,
  readPage,
  updateWithRelations,
  updateInTransaction,
  scalarUpdateValue,
} from '@db/prisma-client';
import { Injectable, NotFoundException } from '@nestjs/common';
import { or } from '@prisma/orm-postgres/orm-client';

@Injectable()
export class PhonesService {
  constructor(private prisma: PrismaClientService) {}

  /**
   * Récupère tous les téléphones avec pagination et filtres
   */
  async findAll(params: {
    skip?: number;
    take?: number;
    cursor?: Prisma.PhoneWhereUniqueInput;
    where?: Prisma.PhoneWhereInput;
    orderBy?: Prisma.PhoneOrderByWithRelationInput;
    include?: Prisma.PhoneInclude;
  } = {}) {
    const { skip, take, cursor, where, orderBy, include } = params;
    return readPage(this.prisma.db, 'Phone', { skip, take, cursor, where, orderBy },
      (query) => projectFields('Phone', query, { include }).all());
  }

  /**
   * Récupère un téléphone par ID
   */
  async findOne(
    phoneWhereUniqueInput: Prisma.PhoneWhereUniqueInput,
    include?: Prisma.PhoneInclude
  ): Promise<Phone | null> {
    const query = this.prisma.db.orm.public.Phone.where(uniqueWhere('Phone', phoneWhereUniqueInput));
    return projectFields('Phone', query, { include }).first();
  }

  /**
   * Récupère un téléphone avec ses relations
   */
  async findOneWithRelations(
    where: Prisma.PhoneWhereUniqueInput,
    include: Prisma.PhoneInclude
  ) {
    return this.findOne(where, include);
  }

  /**
   * Crée un nouveau téléphone
   */
  async create(data: Prisma.PhoneCreateInput): Promise<Phone> {
    if (!data.isPrimary) {
      return this.prisma.db.orm.public.Phone.include('user').create(createData('Phone', data));
    }

    return this.prisma.db.transaction(async (tx) => {
      const connected = data.user?.connect;
      const user = data.userId ? { id: data.userId } : connected
        ? await tx.orm.public.User.where(uniqueWhere('User', connected)).select('id').first()
        : null;
      if (user) {
        await tx.orm.public.User.where({ id: user.id }).forNoKeyUpdate().firstOrThrow();
        await tx.orm.public.Phone.where({ userId: user.id, isPrimary: true })
          .updateAndCount({ isPrimary: false });
      }
      return tx.orm.public.Phone.include('user').create(createData('Phone', data));
    });
  }

  /**
   * Met à jour un téléphone
   */
  async update(params: {
    where: Prisma.PhoneWhereUniqueInput;
    data: Prisma.PhoneUpdateInput;
    include?: Prisma.PhoneInclude;
  }): Promise<Phone> {
    const { where, data, include } = params;

    const apply = updateWithRelations('Phone', include ?? { user: true });
    return this.prisma.db.transaction(async (tx) => {
      if (scalarUpdateValue(data.isPrimary) !== true) {
        return updateInTransaction(tx, 'Phone', where, data, apply);
      }
      const { Phone, User } = tx.orm.public;
      const phone = await Phone.where(uniqueWhere('Phone', where)).select('id', 'userId').first();
      if (!phone) throw new Error('Téléphone non trouvé');
      const connected = data.user?.connect;
      const user = connected
        ? await User.where(uniqueWhere('User', connected)).select('id').first()
        : { id: scalarUpdateValue(data.userId) ?? phone.userId };
      if (!user) throw new Error('Utilisateur non trouvé');
      await User.where({ id: user.id }).forNoKeyUpdate().firstOrThrow();
      await Phone.where({ userId: user.id, isPrimary: true })
        .where((row) => row.id.neq(phone.id))
        .updateAndCount({ isPrimary: false });
      return updateInTransaction(tx, 'Phone', { id: phone.id, userId: phone.userId, AND: where }, data, apply);
    });
  }

  /**
   * Supprime un téléphone
   */
  async delete(where: Prisma.PhoneWhereUniqueInput): Promise<Phone> {
    const deleted = await this.prisma.db.orm.public.Phone.where(uniqueWhere('Phone', where)).deleteFirst();
    if (!deleted) throw new NotFoundException('Phone not found');
    return deleted;
  }

  /**
   * Récupère les téléphones d'un utilisateur
   */
  async findByUser(userId: string) {
    const db = this.prisma.db;
    return db.orm.public.Phone.where({ userId })
      .include('user')
      .orderBy((row, { fns }) => fns.raw`CAST(${row.isPrimary} AS integer)`.returns('pg/int4@1').desc())
      .orderBy((row, { fns }) => fns.raw`${row.phoneType}`.returns('pg/text@1').asc())
      .orderBy((row) => row.createdAt.asc())
      .all();
  }

  /**
   * Récupère les téléphones par type
   */
  async findByType(phoneType: PhoneType) {
    const db = this.prisma.db;
    return db.orm.public.Phone.where({
      phoneType,
    })
      .include('user')
      .orderBy((row) => row.createdAt.asc())
      .all();
  }

  /**
   * Récupère le téléphone primaire d'un utilisateur
   */
  async findPrimaryByUser(userId: string): Promise<Phone | null> {
    const db = this.prisma.db;
    return (
      (await db.orm.public.Phone.where({
        userId,
        isPrimary: true,
      })
        .include('user')
        .first()) ?? null
    );
  }

  /**
   * Définit un téléphone comme primaire
   */
  async setPrimary(phoneId: number): Promise<Phone> {
    const db = this.prisma.db;
    return db.transaction(async (tx) => {
      const phones = tx.orm.public.Phone;
      const phone = await phones.where({ id: phoneId }).select('userId').first();
      if (!phone) throw new Error('Téléphone non trouvé');

      await tx.orm.public.User.where({ id: phone.userId }).forNoKeyUpdate().firstOrThrow();
      await phones.where({ userId: phone.userId, isPrimary: true })
        .where((row) => row.id.neq(phoneId))
        .updateAndCount({ isPrimary: false });
      const updated = await phones.where({ id: phoneId, userId: phone.userId })
        .include('user')
        .updateFirst({ isPrimary: true });
      if (!updated) throw new Error('Téléphone non trouvé');
      return updated;
    });
  }

  /**
   * Recherche des téléphones par numéro
   */
  async searchByNumber(searchTerm: string) {
    const db = this.prisma.db;
    const pattern = `%${searchTerm}%`;
    return db.orm.public.Phone.where((row) => or(
      row.number.ilike(pattern),
      row.countryCode.ilike(pattern),
    )).include('user').orderBy((row) => row.createdAt.desc()).all();
  }

  /**
   * Compte le nombre de téléphones par filtre
   */
  async count(where?: Prisma.PhoneWhereInput): Promise<number> {
    const { total } = await this.prisma.db.orm.public.Phone
      .where(whereDto('Phone', where))
      .aggregate((row) => ({ total: row.count() }));
    return total;
  }

  /**
   * Valide le format d'un numéro de téléphone
   */
  validatePhoneNumber(countryCode: string, number: string): boolean {
    // Validation basique - peut être étendue selon les besoins
    const phoneRegex = /^[0-9+\-\s()]+$/;
    return phoneRegex.test(countryCode + number) && number.length >= 7;
  }
}
