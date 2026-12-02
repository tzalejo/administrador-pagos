import 'reflect-metadata';
import { BadRequestException, Type, ValidationPipe } from '@nestjs/common';
import { CategoriesController } from '../categories/categories.controller';
import { PaymentEntriesController } from '../payment-entries/payment-entries.controller';
import { PeriodsController } from '../periods/periods.controller';
import { ServiceTemplatesController } from '../service-templates/service-templates.controller';

// Same options as the global pipe in main.ts.
const pipe = new ValidationPipe({ whitelist: true, transform: true });

/** Runs a body through the pipe using the type the PATCH handler actually declares. */
function patch(controller: Type, body: object) {
  const metatype = Reflect.getMetadata('design:paramtypes', controller.prototype, 'update')[1];
  return pipe.transform(body, { type: 'body', metatype });
}

interface Case {
  controller: Type;
  partial: object;
  invalid: object[];
  clearable: object[];
  notNullable: string[];
}

const cases: Record<string, Case> = {
  'payment entry': {
    controller: PaymentEntriesController,
    partial: { status: 'paid' },
    invalid: [{ status: 'bogus' }, { amountArs: 'abc' }, { dueDate: 'tomorrow' }, { serviceTemplateId: '1' }],
    clearable: [
      { categoryId: null },
      { amountArs: null },
      { amountUsd: null },
      { paymentMethod: null },
      { dueDate: null },
      { notes: null },
    ],
    notNullable: ['serviceTemplateId', 'status', 'sortOrder'],
  },
  period: {
    controller: PeriodsController,
    partial: { notes: 'hello' },
    invalid: [{ periodDate: 'not-a-date' }, { notes: 5 }],
    clearable: [{ notes: null }],
    notNullable: ['periodDate'],
  },
  category: {
    controller: CategoriesController,
    partial: { label: 'New label' },
    invalid: [{ name: '' }, { label: 7 }],
    clearable: [],
    notNullable: ['name', 'label'],
  },
  'service template': {
    controller: ServiceTemplatesController,
    partial: { isActive: false },
    invalid: [{ name: '' }, { dueDay: 32 }, { defaultAmount: -1 }, { currency: 'EUR' }, { isActive: 'yes' }],
    clearable: [{ categoryId: null }, { dueDay: null }, { defaultAmount: null }, { currency: null }],
    notNullable: ['name', 'isRecurring', 'isActive', 'sortOrder'],
  },
};

describe.each(Object.entries(cases))('PATCH validation: %s', (_name, c) => {
  it('accepts a partial update and keeps only the supplied field', async () => {
    expect({ ...(await patch(c.controller, c.partial)) }).toEqual(c.partial);
  });

  it('ignores unknown fields', async () => {
    const result = await patch(c.controller, { ...c.partial, id: 999, user: { id: 2 }, period: { id: 3 } });

    expect({ ...result }).toEqual(c.partial);
  });

  it.each(c.invalid)('rejects invalid input %j', async (body) => {
    await expect(patch(c.controller, body)).rejects.toBeInstanceOf(BadRequestException);
  });

  it.each(c.notNullable)('rejects null for %s', async (field) => {
    await expect(patch(c.controller, { [field]: null })).rejects.toBeInstanceOf(BadRequestException);
  });

  if (c.clearable.length) {
    it.each(c.clearable)('allows clearing %j', async (body) => {
      expect({ ...(await patch(c.controller, body)) }).toEqual(body);
    });
  }
});
