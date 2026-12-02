import { IsOptional } from 'class-validator';
import { IsDateTime } from './is-date-time.decorator';

export class ListOperationsDto {
  @IsOptional()
  @IsDateTime()
  from?: string;

  @IsOptional()
  @IsDateTime()
  to?: string;
}
