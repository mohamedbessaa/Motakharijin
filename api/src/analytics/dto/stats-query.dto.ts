import { IsEnum, IsNumber, IsOptional } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

export enum StatsScope {
  PERSONAL = 'personal',
  TEAM = 'team',
}

export class StatsQueryDto {
  @ApiPropertyOptional({
    description: 'Filter statistics by regional center ID (auto-scoped for regional staff)',
    example: 6,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  centerId?: number;

  @ApiPropertyOptional({
    description: 'Filter statistics by academic year ID (defaults to current active year if omitted)',
    example: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  academicYearId?: number;

  @ApiPropertyOptional({
    description: 'Portée des statistiques : individuel (personal) ou équipe (team)',
    enum: StatsScope,
    default: StatsScope.PERSONAL,
  })
  @IsOptional()
  @IsEnum(StatsScope)
  scope?: StatsScope;
}
