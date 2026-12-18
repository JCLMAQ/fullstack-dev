import type { SeedOrm } from '../seed-orm';
import { faker } from '@faker-js/faker';
import type { Prisma } from '../../generated/prisma/browser';

export const dataCategory = (j: number): Prisma.CategoryCreateInput => {
  const orderCategory = faker.number.int(100);
  const name = 'Category ' + j.toString();
  return {
    orderCategory,
    name,
  };
};

export const createCategories = async (maxj: number, orm: SeedOrm) => {
  for (let j = 0; j < maxj; j++) {
    console.log('Category: ', j);
    const orderCategory = faker.number.int(100);
    const name = 'Category ' + j.toString();
    await orm.Category.create({
      numSeq: j,
      orderCategory,
      name,
    });
  }
};
