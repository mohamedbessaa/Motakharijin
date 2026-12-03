import { IsEnum, IsNumber, IsOptional, IsString } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { DegreeLevel, ValidationStatus } from '@prisma/client';

export class AuditQueueQueryDto {
  @ApiPropertyOptional({
    description: 'Filter by regional center ID',
    example: 6,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  centerId?: number;

  @ApiPropertyOptional({
    description: 'Filter by academic year ID (defaults to active year if omitted)',
    example: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  academicYearId?: number;

  @ApiPropertyOptional({
    description: 'Filter by degree level (L3 or M2)',
    enum: DegreeLevel,
  })
  @IsOptional()
  @IsEnum(DegreeLevel)
  level?: DegreeLevel;

  @ApiPropertyOptional({
    description: 'Filter by validation status',
    enum: ValidationStatus,
    example: ValidationStatus.PENDING_AUDIT,
  })
  @IsOptional()
  @IsEnum(ValidationStatus)
  status?: ValidationStatus;

  @ApiPropertyOptional({
    description: 'Filter by student specialty name or code',
    example: 'Droit des affaires',
  })
  @IsOptional()
  @IsString()
  specialty?: string;

  @ApiPropertyOptional({
    description: 'Search query across student name, matricule, or matBac',
    example: '2000301058',
  })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({
    description: 'Number of records to skip (pagination offset)',
    default: 0,
    example: 0,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  skip?: number = 0;

  @ApiPropertyOptional({
    description: 'Number of records to take (page size)',
    default: 50,
    example: 50,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  take?: number = 50;

  @ApiPropertyOptional({
    description: 'Filter by auditor user ID (auditedById)',
    example: 2,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  auditedById?: number;

  @ApiPropertyOptional({
    description: 'Filter queue to the assigned scope of a specific sub-auditor',
    example: 5,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  subAuditorId?: number;
}
