import { IsNumber, IsOptional } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { StatsQueryDto, StatsScope } from './stats-query.dto.js';

export { StatsScope };

export class AuditorPerformanceQueryDto extends StatsQueryDto {
  @ApiPropertyOptional({
    description: 'Période en jours pour le calcul de vélocité et du classement (par défaut 30 jours)',
    example: 30,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  timeframeDays?: number;
}
