import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, ValidateNested } from 'class-validator';
import { AuditorScopeInputDto } from './create-sub-auditor.dto.js';

export class UpdateSubAuditorScopesDto {
  @ApiProperty({
    description: 'Updated array of permitted regional center and degree level scopes',
    type: [AuditorScopeInputDto],
    example: [{ centerId: 9, level: 'L3' }, { centerId: 16, level: 'M2' }],
  })
  @IsArray()
  @ArrayMinSize(1, { message: 'Au moins un périmètre d’audit (centre + cycle) doit être assigné.' })
  @ValidateNested({ each: true })
  @Type(() => AuditorScopeInputDto)
  scopes: AuditorScopeInputDto[];
}
