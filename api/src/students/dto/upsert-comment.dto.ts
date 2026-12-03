import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class UpsertCommentDto {
  @ApiProperty({
    description: 'Contenu du commentaire ou rappel contextuel sur l’étudiant',
    example: 'Vérifier la conformité du relevé de notes S5 lors du prochain contrôle.',
  })
  @IsString()
  @IsNotEmpty({ message: 'Le contenu du commentaire ne peut pas être vide.' })
  @MaxLength(3000, { message: 'Le commentaire ne peut pas dépasser 3000 caractères.' })
  content: string;
}
