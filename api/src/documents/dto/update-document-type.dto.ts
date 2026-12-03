import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';

export class UpdateDocumentTypeDto {
  @ApiPropertyOptional({ description: 'Est obligatoire pour les étudiants de Licence L3' })
  @IsBoolean()
  @IsOptional()
  isMandatoryForL3?: boolean;

  @ApiPropertyOptional({ description: 'Est obligatoire pour les étudiants de Master M2' })
  @IsBoolean()
  @IsOptional()
  isMandatoryForM2?: boolean;

  @ApiPropertyOptional({ description: 'Statut actif du type de document' })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}
