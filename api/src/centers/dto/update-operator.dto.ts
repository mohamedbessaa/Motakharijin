import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { Role } from '@prisma/client';

export class UpdateOperatorDto {
  @ApiPropertyOptional({ description: 'Nom complet de l’opérateur', example: 'Karim Bouzid' })
  @IsOptional()
  @IsString()
  fullName?: string;

  @ApiPropertyOptional({ description: 'Identifiant de connexion unique', example: 'op.alger.l3' })
  @IsOptional()
  @IsString()
  username?: string;

  @ApiPropertyOptional({ description: 'Adresse email', example: 'karim.bouzid@ufc.dz' })
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional({
    description: 'Nouveau rôle de l’opérateur',
    enum: [Role.CENTER_LICENCE, Role.CENTER_MASTER],
  })
  @IsOptional()
  @IsEnum([Role.CENTER_LICENCE, Role.CENTER_MASTER], {
    message: 'Le rôle doit être CENTER_LICENCE ou CENTER_MASTER',
  })
  role?: Role;

  @ApiPropertyOptional({ description: 'Nouveau mot de passe (optionnel)', example: 'NouveauPass@2026' })
  @IsOptional()
  @IsString()
  @MinLength(6)
  password?: string;

  @ApiPropertyOptional({ description: 'Activer ou désactiver le compte', example: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

