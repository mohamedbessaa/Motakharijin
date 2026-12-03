import { IsBoolean, IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DegreeLevel } from '@prisma/client';

export class CreateCenterDto {
  @ApiProperty({
    description: 'Code technique unique du centre régional (ex: ALGER_EST, BEJAIA, ORAN)',
    example: 'ALGER_EST',
  })
  @IsString({ message: 'Le code du centre doit être une chaîne de caractères' })
  @IsNotEmpty({ message: 'Le code technique du centre est requis' })
  code!: string;

  @ApiProperty({
    description: 'Nom officiel du centre régional en français (ex: Alger Est)',
    example: 'Alger Est',
  })
  @IsString({ message: 'Le nom en français doit être une chaîne de caractères' })
  @IsNotEmpty({ message: 'Le nom officiel en français est requis' })
  nameFr!: string;

  @ApiProperty({
    description: 'Nom institutionnel du centre régional en arabe (ex: مركز الجزائر شرق)',
    example: 'مركز الجزائر شرق',
  })
  @IsString({ message: 'Le nom en arabe doit être une chaîne de caractères' })
  @IsNotEmpty({ message: 'Le nom institutionnel en arabe est requis' })
  nameAr!: string;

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
    default: true,
  })
  @IsOptional()
  @IsBoolean({ message: 'Le statut actif doit être un booléen' })
  isActive?: boolean;
}
