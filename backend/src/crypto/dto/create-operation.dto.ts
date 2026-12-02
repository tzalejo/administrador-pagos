import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { COST_CURRENCIES, OPERATION_TYPES } from '../domain/operation-rules';
import type { CostCurrency, OperationType } from '../domain/operation-rules';
import { IsDateTime } from './is-date-time.decorator';

/** Shapes and types only; cross-field rules live in domain/operation-rules. */
export class CreateOperationDto {
  @IsIn(OPERATION_TYPES)
  type: OperationType;

  @IsOptional()
  @IsString()
  givenAsset?: string | null;

  @IsOptional()
  @IsString()
  givenAmount?: string | null;

  @IsOptional()
  @IsString()
  receivedAsset?: string | null;

  @IsOptional()
  @IsString()
  receivedAmount?: string | null;

  @IsOptional()
  @IsString()
  feeAsset?: string | null;

  @IsOptional()
  @IsString()
  feeAmount?: string | null;

  @IsOptional()
  @IsString()
  costAmount?: string | null;

  @IsOptional()
  @IsIn(COST_CURRENCIES)
  costCurrency?: CostCurrency | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  externalId?: string | null;

  @IsOptional()
  @IsString()
  notes?: string | null;

  @IsDateTime()
  executedAt: string;
}
