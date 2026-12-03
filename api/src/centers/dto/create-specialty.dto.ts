import { IsEnum, IsNotEmpty, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { DegreeLevel } from '@prisma/client';

export class CreateSpecialtyDto {
  @ApiProperty({
    description: 'Unique specialty code, e.g. L3_GESTION_ENTREPRISES',
    example: 'L3_GESTION_ENTREPRISES',
  })
  @IsString()
  @IsNotEmpty({ message: 'Le code de la spécialité est requis' })
  code!: string;

  @ApiProperty({
    description: 'Specialty label in French',
    example: 'Gestion des entreprises',
  })
  @IsString()
  @IsNotEmpty({ message: 'Le libellé en français est requis' })
  nameFr!: string;

  @ApiProperty({
    description: 'Specialty label in Arabic',
    example: 'تسيير المؤسسات',
  })
  @IsString()
  @IsNotEmpty({ message: 'Le libellé en arabe est requis' })
  nameAr!: string;

  @ApiProperty({
    description: 'Academic degree level: L3 or M2',
    enum: DegreeLevel,
    example: DegreeLevel.L3,
  })
  @IsEnum(DegreeLevel, { message: 'Le niveau doit être L3 ou M2' })
  @IsNotEmpty({ message: 'Le niveau académique est requis' })
  level!: DegreeLevel;

  @ApiProperty({
    description: 'Academic field or domain in Arabic',
    example: 'علوم إقتصادية، و التسيير و علوم تجارية',
  })
  @IsString()
  @IsNotEmpty({ message: 'Le domaine académique en arabe est requis' })
  domainAr!: string;
}
