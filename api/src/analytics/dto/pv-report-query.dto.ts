import { IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString, Matches } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DegreeLevel } from '@prisma/client';

export class PvReportQueryDto {
  @ApiPropertyOptional({
    description: 'Regional center ID (required for central direction, auto-scoped for regional centers)',
    example: 6,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  centerId?: number;

  @ApiPropertyOptional({
    description: 'Academic year ID (defaults to active year if omitted)',
    example: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  academicYearId?: number;

  @ApiProperty({
    description: 'Degree level for the PV report: L3 or M2',
    enum: DegreeLevel,
    example: DegreeLevel.L3,
  })
  @IsNotEmpty({ message: 'Le niveau académique (L3 ou M2) est obligatoire pour générer le PV' })
  @IsEnum(DegreeLevel, { message: 'Le niveau doit être L3 ou M2' })
  level!: DegreeLevel;

  @ApiPropertyOptional({
    description:
      'Comma-separated validation statuses to include (VALIDATED, REJECTED, PENDING_AUDIT, REVISION_REQUIRED, NOT_READY). Defaults to VALIDATED.',
    example: 'VALIDATED,REJECTED',
  })
  @IsOptional()
  @IsString()
  @Matches(/^(VALIDATED|REJECTED|PENDING_AUDIT|REVISION_REQUIRED|NOT_READY)(,(VALIDATED|REJECTED|PENDING_AUDIT|REVISION_REQUIRED|NOT_READY))*$/, {
    message: 'Statuts invalides : utilisez VALIDATED, REJECTED, PENDING_AUDIT, REVISION_REQUIRED ou NOT_READY.',
  })
  statuses?: string;
}
