import { NotFoundException } from '@nestjs/common';
import { PaymentEntriesService } from './payment-entries.service';
import type { User } from '../users/user.entity';

const owner = { id: 1 } as User;
const intruder = { id: 2 } as User;

/** Recursive subset match, enough to emulate TypeORM nested `where` objects. */
function matches(row: any, where: any): boolean {
  return Object.entries(where).every(([key, value]) =>
    value !== null && typeof value === 'object' ? matches(row?.[key] ?? {}, value) : row?.[key] === value,
  );
}

function fakeRepo(rows: any[]) {
  return {
    rows,
    findOne: jest.fn(async ({ where }: any) => rows.find((r) => matches(r, where)) ?? null),
    create: jest.fn((data: any) => ({ ...data })),
    save: jest.fn(async (entity: any) => entity),
    remove: jest.fn(async (entity: any) => entity),
  };
}

function setup() {
  const period = { id: 10, user: { id: owner.id } };
  const entry = { id: 100, notes: 'original', period };
  const entries = fakeRepo([entry]);
  const periods = fakeRepo([period]);
  const categories = { findOne: jest.fn(async (id: number) => ({ id })) };
  const service = new PaymentEntriesService(entries as any, periods as any, categories as any);
  return { service, entry, entries, periods, categories };
}

describe('PaymentEntriesService ownership', () => {
  describe('create', () => {
    const dto = { serviceTemplateId: 5, categoryId: 3 };

    it('lets the period owner create an entry', async () => {
      const { service, entries } = setup();

      await service.create(10, dto, owner);

      expect(entries.save).toHaveBeenCalledWith(
        expect.objectContaining({ period: { id: 10 }, serviceTemplate: { id: 5 }, category: { id: 3 } }),
      );
    });

    it('answers not found to a non-owner and stores nothing', async () => {
      const { service, entries, categories } = setup();

      await expect(service.create(10, dto, intruder)).rejects.toBeInstanceOf(NotFoundException);
      expect(entries.save).not.toHaveBeenCalled();
      expect(categories.findOne).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('lets the owner update an entry', async () => {
      const { service } = setup();

      const result = await service.update(100, { notes: 'changed' }, owner);

      expect(result.notes).toBe('changed');
    });

    it('answers not found to a non-owner and changes nothing', async () => {
      const { service, entry, entries } = setup();

      await expect(service.update(100, { notes: 'changed' }, intruder)).rejects.toBeInstanceOf(NotFoundException);
      expect(entry.notes).toBe('original');
      expect(entries.save).not.toHaveBeenCalled();
    });

    it('clears the category when categoryId is null', async () => {
      const { service } = setup();

      const result = await service.update(100, { categoryId: null }, owner);

      expect(result.category).toBeNull();
    });
  });

  describe('remove', () => {
    it('lets the owner delete an entry', async () => {
      const { service, entry, entries } = setup();

      await service.remove(100, owner);

      expect(entries.remove).toHaveBeenCalledWith(entry);
    });

    it('answers not found to a non-owner and deletes nothing', async () => {
      const { service, entries } = setup();

      await expect(service.remove(100, intruder)).rejects.toBeInstanceOf(NotFoundException);
      expect(entries.remove).not.toHaveBeenCalled();
    });

    it('answers a non-owner exactly like a nonexistent entry', async () => {
      const { service } = setup();

      const foreign = await service.remove(100, intruder).catch((e) => e.getResponse());
      const missing = await service.remove(999, intruder).catch((e) => e.getResponse());

      expect(foreign).toEqual(missing);
    });
  });
});
