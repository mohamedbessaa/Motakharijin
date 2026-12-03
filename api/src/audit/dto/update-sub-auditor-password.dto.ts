import { IsBoolean, IsNotEmpty, IsOptional, IsString, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateSubAuditorPasswordDto {
  @ApiProperty({
    description: 'Nouveau mot de passe du sous-auditeur (minimum 6 caractères)',
    example: 'Ufc#2026@Pass',
  })
  @IsNotEmpty({ message: 'Le mot de passe ne peut pas être vide.' })
  @IsString({ message: 'Le mot de passe doit être une chaîne de caractères.' })
  @MinLength(6, { message: 'Le mot de passe doit contenir au moins 6 caractères.' })
  password: string;

  @ApiPropertyOptional({
    description: 'Forcer le sous-auditeur à changer son mot de passe lors de sa prochaine connexion',
    default: true,
  })
  @IsOptional()
  @IsBoolean({ message: 'Le champ mustChangePassword doit être un booléen.' })
  mustChangePassword?: boolean;
}
