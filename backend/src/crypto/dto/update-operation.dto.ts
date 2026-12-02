import { OmitType, PartialType } from '@nestjs/mapped-types';
import { IsIn, ValidateIf } from 'class-validator';
import { OPERATION_TYPES } from '../domain/operation-rules';
import type { OperationType } from '../domain/operation-rules';
import { CreateOperationDto } from './create-operation.dto';
import { IsDateTime } from './is-date-time.decorator';

// `type` and `executedAt` are required on every operation: they may be omitted but not null.
// Cross-field rules are checked on the merged operation, in the service.
export class UpdateOperationDto extends PartialType(
  OmitType(CreateOperationDto, ['type', 'executedAt'] as const),
  { skipNullProperties: false },
) {
  @ValidateIf((_, value) => value !== undefined)
  @IsIn(OPERATION_TYPES)
  type?: OperationType;

  @ValidateIf((_, value) => value !== undefined)
  @IsDateTime()
  executedAt?: string;
}
