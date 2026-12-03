import { IsBoolean, IsEnum, IsOptional, IsString } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { DegreeLevel } from '@prisma/client';

export class UpdateCenterDto {
  @ApiPropertyOptional({
    description: 'Nom officiel du centre régional en français',
    example: 'Alger Est',
  })
  @IsOptional()
  @IsString({ message: 'Le nom en français doit être une chaîne de caractères' })
  nameFr?: string;

  @ApiPropertyOptional({
    description: 'Nom institutionnel du centre régional en arabe',
    example: 'مركز الجزائر شرق',
  })
  @IsOptional()
  @IsString({ message: 'Le nom en arabe doit être une chaîne de caractères' })
  nameAr?: string;

  @ApiPropertyOptional({
    description: 'Cycle d’études géré par ce centre (L3, M2, ou null si multi-cycle)',
    enum: DegreeLevel,
    example: 'L3',
  })
  @IsOptional()
  @IsEnum(DegreeLevel, { message: 'Le niveau doit être L3 ou M2' })
  level?: DegreeLevel;

  @ApiPropertyOptional({
    description: 'Indique si le centre est actif et opérationnel',
    example: true,
  })
  @IsOptional()
  @IsBoolean({ message: 'Le statut actif doit être un booléen' })
  isActive?: boolean;
}
