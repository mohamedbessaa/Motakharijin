import { IsNotEmpty, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class LoginDto {
  @ApiProperty({
    description: 'Username or account identifier',
    example: 'admin.sded',
  })
  @IsString()
  @IsNotEmpty({ message: "Le nom d'utilisateur est requis" })
  username!: string;

  @ApiProperty({
    description: 'Account password',
    example: 'Ufc@2026',
  })
  @IsString()
  @IsNotEmpty({ message: 'Le mot de passe est requis' })
  password!: string;
}
