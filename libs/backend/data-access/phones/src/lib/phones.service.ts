import { Phone, PhoneType, Prisma } from '@db/prisma';
import { PrismaClientService } from '@db/prisma-client';
import { Injectable } from '@nestjs/common';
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
    return this.prisma.phone.findMany({
      skip,
      take,
      cursor,
      where,
      orderBy,
      include,
    });
  }

  /**
   * Récupère un téléphone par ID
   */
  async findOne(
    phoneWhereUniqueInput: Prisma.PhoneWhereUniqueInput,
    include?: Prisma.PhoneInclude
  ): Promise<Phone | null> {
    return this.prisma.phone.findUnique({
      where: phoneWhereUniqueInput,
      include,
    });
  }

  /**
   * Récupère un téléphone avec ses relations
   */
  async findOneWithRelations(
    where: Prisma.PhoneWhereUniqueInput,
    include: Prisma.PhoneInclude
  ) {
    return this.prisma.phone.findUnique({
      where,
      include,
    });
  }

  /**
   * Crée un nouveau téléphone
   */
  async create(data: Prisma.PhoneCreateInput): Promise<Phone> {
    // Si ce téléphone est marqué comme primaire, désactiver les autres téléphones primaires de l'utilisateur
    if (data.isPrimary) {
      await this.prisma.phone.updateMany({
        where: {
          userId: typeof data.user === 'string' ? data.user : data.user.connect?.id,
          isPrimary: true,
        },
        data: {
          isPrimary: false,
        },
      });
    }

    return this.prisma.phone.create({
      data,
      include: {
        user: true,
      },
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

    // Si on marque ce téléphone comme primaire, désactiver les autres
    if (data.isPrimary === true) {
      const phone = await this.prisma.phone.findUnique({ where });
      if (phone) {
        await this.prisma.phone.updateMany({
          where: {
            userId: phone.userId,
            isPrimary: true,
            id: { not: phone.id },
          },
          data: {
            isPrimary: false,
          },
        });
      }
    }

    return this.prisma.phone.update({
      data,
      where,
      include: include || {
        user: true,
      },
    });
  }

  /**
   * Supprime un téléphone
   */
  async delete(where: Prisma.PhoneWhereUniqueInput): Promise<Phone> {
    return this.prisma.phone.delete({
      where,
    });
  }

  /**
   * Récupère les téléphones d'un utilisateur
   */
  async findByUser(userId: string) {
    const db = await this.prisma.getPrisma8();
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
    const db = await this.prisma.getPrisma8();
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
    const db = await this.prisma.getPrisma8();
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
    const db = await this.prisma.getPrisma8();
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
        .update({ isPrimary: true });
      if (!updated) throw new Error('Téléphone non trouvé');
      return updated;
    });
  }

  /**
   * Recherche des téléphones par numéro
   */
  async searchByNumber(searchTerm: string) {
    const db = await this.prisma.getPrisma8();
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
    return this.prisma.phone.count({ where });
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
