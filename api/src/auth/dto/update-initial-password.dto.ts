import { IsNotEmpty, IsString, Matches, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateInitialPasswordDto {
  @ApiProperty({
    description: 'Mot de passe temporaire actuel fourni par l’administrateur',
    example: 'Ufc@2026',
  })
  @IsString()
  @IsNotEmpty({ message: 'Le mot de passe temporaire actuel est requis' })
  currentPassword!: string;

  @ApiProperty({
    description: 'Nouveau mot de passe fort et définitif',
    example: 'NouveauSecret@2026',
    minLength: 8,
  })
  @IsString()
  @IsNotEmpty({ message: 'Le nouveau mot de passe est requis' })
  @MinLength(8, { message: 'Le nouveau mot de passe doit comporter au moins 8 caractères' })
  @Matches(/^(?=.*[A-Za-z])(?=.*\d)/, {
    message: 'Le mot de passe doit contenir au moins une lettre et un chiffre',
  })
  newPassword!: string;
}

