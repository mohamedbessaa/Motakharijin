import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';

export class CreateDocumentTypeDto {
  @ApiProperty({ description: 'Code unique du document (ex: WORK_ATTESTATION)', example: 'INTERNSHIP_ATTESTATION' })
  @IsString()
  @IsNotEmpty()
  code: string;

  @ApiProperty({ description: 'Intitulé officiel en français', example: 'Attestation de stage pratique' })
  @IsString()
  @IsNotEmpty()
  nameFr: string;

  @ApiProperty({ description: 'Intitulé officiel en arabe', example: 'شهادة تربص تطبيقي' })
  @IsString()
  @IsNotEmpty()
  nameAr: string;

  @ApiPropertyOptional({ description: 'Ordre d’affichage dans l’interface', example: 10, default: 10 })
  @IsNumber()
  @IsOptional()
  displayOrder?: number;

  @ApiPropertyOptional({ description: 'Est obligatoire pour les étudiants de Licence L3', default: false })
  @IsBoolean()
  @IsOptional()
  isMandatoryForL3?: boolean;

  @ApiPropertyOptional({ description: 'Est obligatoire pour les étudiants de Master M2', default: false })
  @IsBoolean()
  @IsOptional()
  isMandatoryForM2?: boolean;

  @ApiPropertyOptional({ description: 'Statut actif du type de document', default: true })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}
