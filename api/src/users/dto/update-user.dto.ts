import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MinLength,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Role } from '@prisma/client';

export class UpdateUserDto {
  @ApiPropertyOptional({ description: 'Nom d’utilisateur' })
  @IsOptional()
  @IsString()
  @MinLength(3, { message: 'Le nom d’utilisateur doit comporter au moins 3 caractères' })
  @Matches(/^[a-zA-Z0-9._-]+$/, {
    message: 'Le nom d’utilisateur ne peut contenir que des lettres, chiffres, tirets et points',
  })
  username?: string;

  @ApiPropertyOptional({ description: 'Nom et prénom complets' })
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Le nom complet ne peut pas être vide' })
  fullName?: string;

  @ApiPropertyOptional({ description: 'Adresse email professionnelle' })
  @IsOptional()
  @IsEmail({}, { message: 'Adresse email invalide' })
  email?: string;

  @ApiPropertyOptional({ description: 'Rôle système attribué', enum: Role })
  @IsOptional()
  @IsEnum(Role, { message: 'Rôle système invalide' })
  role?: Role;

  @ApiPropertyOptional({ description: 'Identifiant du centre régional rattaché' })
  @IsOptional()
  @IsInt({ message: 'L’identifiant du centre doit être un entier' })
  centerId?: number | null;

  @ApiPropertyOptional({ description: 'Nouveau mot de passe réinitialisé' })
  @IsOptional()
  @IsString()
  @MinLength(8, { message: 'Le mot de passe doit comporter au moins 8 caractères' })
  @Matches(/^(?=.*[A-Za-z])(?=.*\d)/, {
    message: 'Le mot de passe doit contenir au moins une lettre et un chiffre',
  })
  password?: string;

  @ApiPropertyOptional({ description: 'Statut actif du compte' })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

