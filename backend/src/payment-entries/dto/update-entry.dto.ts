import { OmitType, PartialType } from '@nestjs/mapped-types';
import { IsIn, IsNumber, ValidateIf } from 'class-validator';
import { CreateEntryDto, ENTRY_STATUSES } from './create-entry.dto';

// `status` and `sortOrder` are non-nullable columns: they may be omitted but not null,
// so they are redeclared instead of inheriting the create DTO's @IsOptional.
export class UpdateEntryDto extends PartialType(
  OmitType(CreateEntryDto, ['status', 'sortOrder'] as const),
  { skipNullProperties: false },
) {
  @ValidateIf((_, value) => value !== undefined)
  @IsIn(ENTRY_STATUSES)
  status?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsNumber()
  sortOrder?: number;
}
