import { applyDecorators } from '@nestjs/common';
import { IsISO8601, Matches } from 'class-validator';

/**
 * A real calendar date-time with an explicit offset, so the server timezone never matters.
 * Only YYYY-MM-DD dates: ISO week and ordinal dates are valid ISO 8601 but `new Date` cannot parse them.
 */
export const IsDateTime = () =>
  applyDecorators(
    IsISO8601({ strict: true }),
    Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/, {
      message: '$property must be a YYYY-MM-DD date-time with a timezone offset',
    }),
  );
