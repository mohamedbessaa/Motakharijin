import { IsBoolean, IsOptional, IsString } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateExcelMappingDto {
  @ApiPropertyOptional({ description: 'En-tête attendu dans la feuille Excel' })
  @IsOptional()
  @IsString()
  excelHeader?: string;

  @ApiPropertyOptional({ description: 'Indique si la colonne est obligatoire pour l importation' })
  @IsOptional()
  @IsBoolean()
  isRequired?: boolean;

  @ApiPropertyOptional({ description: 'Libellé français' })
  @IsOptional()
  @IsString()
  labelFr?: string;

  @ApiPropertyOptional({ description: 'Libellé arabe' })
  @IsOptional()
  @IsString()
  labelAr?: string;
}
