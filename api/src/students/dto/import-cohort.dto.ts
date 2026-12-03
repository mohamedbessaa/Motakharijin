import { IsEnum, IsIn, IsNumber, IsOptional } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { DegreeLevel } from '@prisma/client';

export class ImportCohortDto {
  @ApiPropertyOptional({
    description: 'Target regional center ID (required for CENTRAL_ADMIN, auto-inferred for CENTER_* staff)',
    example: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  centerId?: number;

  @ApiPropertyOptional({
    description: 'Target academic year ID (defaults to current active year if omitted)',
    example: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  academicYearId?: number;

  @ApiPropertyOptional({
    description: 'Target degree level (L3 or M2, auto-enforced for regional accounts)',
    enum: DegreeLevel,
  })
  @IsOptional()
  @IsEnum(DegreeLevel)
  level?: DegreeLevel;
}

export class SupplementaryImportDto extends ImportCohortDto {
  @ApiPropertyOptional({
    description: "'true' = analyse only, nothing written (default); 'false' = insert the new students",
    enum: ['true', 'false'],
  })
  @IsOptional()
  @IsIn(['true', 'false'])
  dryRun?: string;
}
