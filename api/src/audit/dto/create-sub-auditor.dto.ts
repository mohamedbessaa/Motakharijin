import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { DegreeLevel } from '@prisma/client';

export class AuditorScopeInputDto {
  @ApiProperty({ description: 'Regional Center ID (1..60)', example: 9 })
  @IsInt()
  @Type(() => Number)
  centerId: number;

  @ApiProperty({ description: 'Degree Level (L3 or M2)', enum: DegreeLevel, example: DegreeLevel.L3 })
  @IsEnum(DegreeLevel)
  level: DegreeLevel;
}

export class CreateSubAuditorDto {
  @ApiProperty({ description: 'Unique username for the sub-auditor', example: 'sub.blida.l3' })
  @IsString()
  @IsNotEmpty()
  username: string;

  @ApiProperty({ description: 'Full legal/display name of the sub-auditor', example: 'Karim Boukhalfa' })
  @IsString()
  @IsNotEmpty()
  fullName: string;

  @ApiPropertyOptional({ description: 'Initial login password (defaults to Ufc@2026)', example: 'Ufc@2026' })
  @IsOptional()
  @IsString()
  @MinLength(6)
  password?: string;

  @ApiPropertyOptional({ description: 'Official email address', example: 'karim.boukhalfa@ufc.dz' })
  @IsOptional()
  @ValidateIf((o) => typeof o.email === 'string' && o.email.trim().length > 0)
  @IsEmail()
  email?: string;

  @ApiProperty({
    description: 'Array of permitted regional center and degree level scopes',
    type: [AuditorScopeInputDto],
    example: [{ centerId: 9, level: 'L3' }],
  })
  @IsArray()
  @ArrayMinSize(1, { message: 'Au moins un périmètre d’audit (centre + cycle) doit être assigné.' })
  @ValidateNested({ each: true })
  @Type(() => AuditorScopeInputDto)
  scopes: AuditorScopeInputDto[];
}
