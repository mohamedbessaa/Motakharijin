import { IsArray, IsEnum, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export enum AuditDecision {
  APPROVE = 'APPROVE',
  REJECT = 'REJECT',
}

export class ReviewDossierDto {
  @ApiProperty({
    description: 'Decision on the graduating student file: APPROVE or REJECT',
    enum: AuditDecision,
    example: AuditDecision.APPROVE,
  })
  @IsEnum(AuditDecision, { message: 'La décision doit être APPROVE ou REJECT' })
  decision!: AuditDecision;

  @ApiPropertyOptional({
    description: 'Array of rejection reason codes (required when decision is REJECT)',
    example: ['DOCUMENT_ILLEGIBLE', 'MISSING_OFFICIAL_STAMP'],
    type: [String],
  })
  @IsOptional()
  @IsArray({ message: 'Les motifs de rejet doivent être une liste de codes' })
  @IsString({ each: true, message: 'Chaque motif de rejet doit être une chaîne' })
  rejectionReasonCodes?: string[];

  @ApiPropertyOptional({
    description: 'Auditor comments and instructions for the regional center',
    example: 'Le scan du diplôme du Baccalauréat est tronqué sur la signature officielle.',
  })
  @IsOptional()
  @IsString()
  notes?: string;
}
