import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsNotEmpty, IsOptional } from 'class-validator';
import { DegreeLevel } from '@prisma/client';

export class UpsertSpecialtyExceptionDto {
  @ApiProperty({ description: 'ID ou code de la spécialité cible', example: '1 ou DROIT_AFFAIRES' })
  @IsNotEmpty()
  specialtyId: number | string;

  @ApiProperty({ description: 'Est obligatoire (true = forcé requis, false = exempté / optionnel)' })
  @IsBoolean()
  isMandatory: boolean;

  @ApiPropertyOptional({ enum: DegreeLevel, description: 'Niveau optionnel si specialtyId est un nom brut' })
  @IsEnum(DegreeLevel)
  @IsOptional()
  level?: DegreeLevel;
}
