import { IsInt, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export class InitiateTransferDto {
  @ApiProperty({
    description: "ID de l'étudiant à transférer",
    example: 101,
  })
  @Type(() => Number)
  @IsInt({ message: "L'identifiant de l'étudiant doit être un entier valide" })
  @IsNotEmpty({ message: "L'identifiant de l'étudiant est requis" })
  studentId!: number;

  @ApiProperty({
    description: 'ID du centre universitaire de destination',
    example: 5,
  })
  @Type(() => Number)
  @IsInt({ message: 'Le centre de destination doit être un entier valide' })
  @IsNotEmpty({ message: 'Le centre de destination est requis' })
  toCenterId!: number;

  @ApiPropertyOptional({
    description: 'Motif ou justification de la demande de transfert',
    example: "Déménagement de résidence de l'étudiant ou réaffectation administrative",
  })
  @IsOptional()
  @IsString({ message: 'Le motif doit être une chaîne de caractères' })
  @MaxLength(500, { message: 'Le motif ne peut dépasser 500 caractères' })
  reason?: string;
}

