import { IsNotEmpty, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateHotkeysDto {
  @ApiProperty({
    description: 'Touche pour valider le dossier en Mode Focus',
    example: 'A',
  })
  @IsString()
  @IsNotEmpty({ message: 'La touche de validation est obligatoire' })
  hotkeyValidate!: string;

  @ApiProperty({
    description: 'Touche pour rejeter le dossier en Mode Focus',
    example: 'R',
  })
  @IsString()
  @IsNotEmpty({ message: 'La touche de rejet est obligatoire' })
  hotkeyReject!: string;

  @ApiProperty({
    description: 'Touche pour passer au dossier suivant en Mode Focus',
    example: 'S',
  })
  @IsString()
  @IsNotEmpty({ message: 'La touche pour passer est obligatoire' })
  hotkeySkip!: string;
}
