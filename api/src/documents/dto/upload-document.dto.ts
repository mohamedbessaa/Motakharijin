import { IsNotEmpty, IsNumber } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

export class UploadDocumentDto {
  @ApiProperty({
    description: 'DocumentType ID (from DocumentType reference table)',
    example: 1,
  })
  @Type(() => Number)
  @IsNumber({}, { message: 'documentTypeId doit être un identifiant numérique' })
  @IsNotEmpty({ message: 'documentTypeId est requis' })
  documentTypeId!: number;
}
