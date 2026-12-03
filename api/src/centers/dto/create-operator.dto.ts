import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsOptional, IsString, MinLength } from 'class-validator';
import { Role } from '@prisma/client';

export class CreateOperatorDto {
  @ApiProperty({ description: 'Identifiant de connexion unique', example: 'op.alger.l3' })
  @IsString()
  @IsNotEmpty()
  username: string;

  @ApiProperty({ description: 'Nom complet de l’opérateur', example: 'Karim Bouzid' })
  @IsString()
  @IsNotEmpty()
  fullName: string;

  @ApiPropertyOptional({ description: 'Adresse email', example: 'karim.bouzid@ufc.dz' })
  @IsOptional()
  @IsString()
  email?: string;

  @ApiProperty({ description: 'Mot de passe initial', example: 'Ufc@2026' })
  @IsString()
  @MinLength(6)
  password: string;

  @ApiProperty({
    description: 'Rôle de l’opérateur au sein du centre (Licence ou Master)',
    enum: [Role.CENTER_LICENCE, Role.CENTER_MASTER],
    example: Role.CENTER_LICENCE,
  })
  @IsEnum([Role.CENTER_LICENCE, Role.CENTER_MASTER], {
    message: 'Le rôle doit être CENTER_LICENCE ou CENTER_MASTER',
  })
  role: Role;
}

