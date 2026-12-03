import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { DegreeLevel } from '@prisma/client';

export class UpdateStudentDto {
  @ApiPropertyOptional({ description: 'Numéro d’Identification Nationale (NIN)' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  nin?: string;

  @ApiPropertyOptional({ description: 'Matricule du Baccalauréat' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  matBac?: string;

  @ApiPropertyOptional({ description: 'Année d’obtention du Bac' })
  @IsOptional()
  @IsInt()
  bacYear?: number;

  @ApiPropertyOptional({ description: 'Nom de famille en français' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  lastNameFr?: string;

  @ApiPropertyOptional({ description: 'Prénom en français' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  firstNameFr?: string;

  @ApiPropertyOptional({ description: 'Nom de famille en arabe' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  lastNameAr?: string;

  @ApiPropertyOptional({ description: 'Prénom en arabe' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  firstNameAr?: string;

  @ApiPropertyOptional({ description: 'Date de naissance (ISO string)' })
  @IsOptional()
  @IsDateString()
  dob?: string;

  @ApiPropertyOptional({ description: 'Intitulé de la spécialité' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  specialty?: string;

  @ApiPropertyOptional({ description: 'Filière / Domaine en arabe' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  domainAr?: string;

  @ApiPropertyOptional({ description: 'Cycle d’études (L3 ou M2)', enum: DegreeLevel })
  @IsOptional()
  @IsEnum(DegreeLevel)
  level?: DegreeLevel;
}

