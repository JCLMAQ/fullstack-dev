import { Address, AddressType, Prisma } from '@db/prisma';
import { createData, uniqueWhere, PrismaClientService } from '@db/prisma-client';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { or } from '@prisma/orm-postgres/orm-client';

// Helper function for type-safe error handling
function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

@Injectable()
export class AddressService {
  constructor(private prisma: PrismaClientService) {}

  // Create a new address
  async create(data: Prisma.AddressCreateInput & { countryIso: string }): Promise<Address> {
    try {
      const db = this.prisma.db;
      const values = createData('Address', data);
      if (!data.isPrimary) return await db.orm.public.Address.include('user').create(values);

      return await db.transaction(async (tx) => {
        const connected = data.user?.connect;
        const user = data.userId ? { id: data.userId } : connected
          ? await tx.orm.public.User.where(uniqueWhere('User', connected)).select('id').first()
          : null;
        if (user) {
          await tx.orm.public.User.where({ id: user.id }).forNoKeyUpdate().firstOrThrow();
          await tx.orm.public.Address.where({ userId: user.id, isPrimary: true })
            .updateAndCount({ isPrimary: false });
        }
        return tx.orm.public.Address.include('user').create(values);
      });
    } catch (error) {
      throw new BadRequestException(`Failed to create address: ${getErrorMessage(error)}`);
    }
  }

  // Find all addresses with optional filters
  async findAll(params?: {
    skip?: number;
    take?: number;
    where?: Prisma.AddressWhereInput;
    orderBy?: { [key: string]: 'asc' | 'desc' };
    include?: Prisma.AddressInclude;
  }): Promise<Address[]> {
    const { skip, take, where, orderBy, include } = params || {};

    try {
      return await this.prisma.query('Address').findMany({
        skip,
        take,
        where,
        orderBy: orderBy || { createdAt: 'desc' },
        include: include || {
          user: true,
        },
      });
    } catch (error) {
      throw new BadRequestException(`Failed to fetch addresses: ${getErrorMessage(error)}`);
    }
  }

  // Find address by ID
  async findOne(id: number): Promise<Address> {
    try {
      const db = this.prisma.db;
      const address =
        (await db.orm.public.Address.where({ id }).include('user').first()) ?? null;

      if (!address) {
        throw new NotFoundException(`Address with ID ${id} not found`);
      }

      return address;
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new BadRequestException(`Failed to fetch address: ${getErrorMessage(error)}`);
    }
  }

  // Update address
  async update(id: number, data: Prisma.AddressUpdateInput): Promise<Address> {
    try {
      const db = this.prisma.db;
      const existingAddress = await db.orm.public.Address.where({ id }).first();

      if (!existingAddress) {
        throw new NotFoundException(`Address with ID ${id} not found`);
      }

      // If this address is being set as primary, unset other primary addresses for the same user
      if (data.isPrimary === true) {
        await this.unsetPrimaryAddresses(existingAddress.userId);
      }

      return await this.prisma.query('Address').update({
        where: { id },
        data,
        include: {
          user: true,
        },
      });
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new BadRequestException(`Failed to update address: ${getErrorMessage(error)}`);
    }
  }

  // Delete address
  async remove(id: number): Promise<Address> {
    try {
      const db = this.prisma.db;
      const deleted = await db.orm.public.Address.where({ id }).deleteFirst();
      if (!deleted) throw new NotFoundException(`Address with ID ${id} not found`);
      return deleted;
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new BadRequestException(`Failed to delete address: ${getErrorMessage(error)}`);
    }
  }

  // Find addresses by user
  async findByUser(userId: string): Promise<Address[]> {
    try {
      const db = this.prisma.db;
      return await db.orm.public.Address.where({ userId })
        .include('user')
        .orderBy((row, { fns }) => fns.raw`CAST(${row.isPrimary} AS integer)`.returns('pg/int4@1').desc())
        .orderBy((row) => row.createdAt.desc())
        .all();
    } catch (error) {
      throw new BadRequestException(`Failed to fetch addresses for user: ${getErrorMessage(error)}`);
    }
  }

  // Find addresses by type
  async findByType(type: AddressType): Promise<Address[]> {
    try {
      const db = this.prisma.db;
      return await db.orm.public.Address.where({ addressType: type })
        .include('user')
        .orderBy((row) => row.createdAt.desc())
        .all();
    } catch (error) {
      throw new BadRequestException(`Failed to fetch addresses by type: ${getErrorMessage(error)}`);
    }
  }

  // Get primary address for user
  async getPrimaryAddress(userId: string): Promise<Address | null> {
    try {
      const db = this.prisma.db;
      return (
        (await db.orm.public.Address.where({
          userId,
          isPrimary: true,
        })
          .include('user')
          .first()) ?? null
      );
    } catch (error) {
      throw new BadRequestException(`Failed to fetch primary address: ${getErrorMessage(error)}`);
    }
  }

  // Set address as primary
  async setPrimary(id: number): Promise<Address> {
    try {
      const db = this.prisma.db;
      return await db.transaction(async (tx) => {
        const addresses = tx.orm.public.Address;
        const address = await addresses.where({ id }).select('userId').first();
        if (!address) throw new NotFoundException(`Address with ID ${id} not found`);

        await tx.orm.public.User.where({ id: address.userId }).forNoKeyUpdate().firstOrThrow();
        await addresses.where({ userId: address.userId, isPrimary: true })
          .where((row) => row.id.neq(id))
          .updateAndCount({ isPrimary: false });
        const updated = await addresses.where({ id, userId: address.userId })
          .include('user')
          .updateFirst({ isPrimary: true });
        if (!updated) throw new NotFoundException(`Address with ID ${id} not found`);
        return updated;
      });
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new BadRequestException(`Failed to set address as primary: ${getErrorMessage(error)}`);
    }
  }

  // Search addresses by location
  async searchAddresses(searchTerm: string): Promise<Address[]> {
    try {
      const db = this.prisma.db;
      const pattern = `%${searchTerm}%`;
      return await db.orm.public.Address.where((row) => or(
        row.street.ilike(pattern),
        row.city.ilike(pattern),
        row.state.ilike(pattern),
        row.zipCode.ilike(pattern),
        row.country.ilike(pattern),
      )).include('user').orderBy((row) => row.createdAt.desc()).all();
    } catch (error) {
      throw new BadRequestException(`Failed to search addresses: ${getErrorMessage(error)}`);
    }
  }

  // Find addresses by city
  async findByCity(city: string): Promise<Address[]> {
    try {
      const db = this.prisma.db;
      return await db.orm.public.Address
        .where((row, { fns }) => fns.raw`LOWER(${row.city}) = LOWER(${city})`.returns('pg/bool@1'))
        .include('user')
        .orderBy((row) => row.createdAt.desc())
        .all();
    } catch (error) {
      throw new BadRequestException(`Failed to fetch addresses by city: ${getErrorMessage(error)}`);
    }
  }

  // Find addresses by country
  async findByCountry(country: string): Promise<Address[]> {
    try {
      const db = this.prisma.db;
      return await db.orm.public.Address
        .where((row, { fns }) => fns.raw`LOWER(${row.country}) = LOWER(${country})`.returns('pg/bool@1'))
        .include('user')
        .orderBy((row) => row.createdAt.desc())
        .all();
    } catch (error) {
      throw new BadRequestException(`Failed to fetch addresses by country: ${getErrorMessage(error)}`);
    }
  }

  // Private helper method to unset primary addresses for a user
  private async unsetPrimaryAddresses(userId: string): Promise<void> {
    const db = this.prisma.db;
    await db.orm.public.Address.where({ userId, isPrimary: true })
      .updateAndCount({ isPrimary: false });
  }
}
