import {
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Role } from '@prisma/client';

export class CreateUserDto {
  @ApiProperty({
    description: 'Nom d’utilisateur unique',
    example: 'operator.alger_est',
  })
  @IsString()
  @IsNotEmpty({ message: 'Le nom d’utilisateur est requis' })
  @MinLength(3, { message: 'Le nom d’utilisateur doit comporter au moins 3 caractères' })
  @Matches(/^[a-zA-Z0-9._-]+$/, {
    message: 'Le nom d’utilisateur ne peut contenir que des lettres, chiffres, tirets et points',
  })
  username!: string;

  @ApiPropertyOptional({
    description: 'Adresse email professionnelle',
    example: 'operator@ufc-alger.dz',
  })
  @IsOptional()
  @IsEmail({}, { message: 'Adresse email invalide' })
  email?: string;

  @ApiPropertyOptional({
    description: 'Mot de passe temporaire (au moins 8 caractères, 1 lettre et 1 chiffre)',
    example: 'UfcSecure@2026',
    minLength: 8,
  })
  @IsOptional()
  @IsString()
  @MinLength(8, { message: 'Le mot de passe doit comporter au moins 8 caractères' })
  @Matches(/^(?=.*[A-Za-z])(?=.*\d)/, {
    message: 'Le mot de passe doit contenir au moins une lettre et un chiffre',
  })
  password?: string;

  @ApiProperty({
    description: 'Nom complet ou fonction de l’utilisateur',
    example: 'Responsable L3 Alger Centre',
  })
  @IsString()
  @IsNotEmpty({ message: 'Le nom complet est requis' })
  fullName!: string;

  @ApiProperty({
    description: 'Rôle attribué au compte',
    enum: Role,
    example: Role.CENTER_LICENCE,
  })
  @IsEnum(Role, { message: 'Rôle utilisateur invalide' })
  role!: Role;

  @ApiPropertyOptional({
    description: 'Identifiant du centre régional rattaché (requis pour les opérateurs)',
    example: 1,
  })
  @IsOptional()
  @IsInt({ message: 'L’identifiant du centre doit être un entier' })
  centerId?: number;
}

