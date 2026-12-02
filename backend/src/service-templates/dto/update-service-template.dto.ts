import { OmitType, PartialType } from '@nestjs/mapped-types';
import { IsBoolean, IsNumber, ValidateIf } from 'class-validator';
import { CreateServiceTemplateDto } from './create-service-template.dto';

// These are non-nullable columns: they may be omitted but not null,
// so they are redeclared instead of inheriting the create DTO's @IsOptional.
export class UpdateServiceTemplateDto extends PartialType(
  OmitType(CreateServiceTemplateDto, ['isRecurring', 'isActive', 'sortOrder'] as const),
  { skipNullProperties: false },
) {
  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  isRecurring?: boolean;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  isActive?: boolean;

  @ValidateIf((_, value) => value !== undefined)
  @IsNumber()
  sortOrder?: number;
}
