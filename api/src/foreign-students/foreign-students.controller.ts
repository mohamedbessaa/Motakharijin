import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { Type } from 'class-transformer';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { ForeignStudentsService } from './foreign-students.service.js';

class SetForeignStatusDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @Type(() => Number)
  @IsInt({ each: true })
  studentIds!: number[];

  @IsBoolean()
  isForeign!: boolean;
}

class CreateForeignDocumentTypeDto {
  @IsOptional()
  @IsString()
  @MaxLength(60)
  code?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  nameFr!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  nameAr!: string;

  @IsOptional()
  @IsBoolean()
  isMandatoryForL3?: boolean;

  @IsOptional()
  @IsBoolean()
  isMandatoryForM2?: boolean;
}

class UpdateForeignDocumentTypeDto {
  @IsOptional()
  @IsBoolean()
  isMandatoryForL3?: boolean;

  @IsOptional()
  @IsBoolean()
  isMandatoryForM2?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

function parseId(id: string): number {
  const n = parseInt(id, 10);
  if (isNaN(n)) throw new BadRequestException("L'identifiant doit être un nombre.");
  return n;
}

@ApiTags('foreign-students')
@ApiBearerAuth()
@Controller('foreign-students')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.CENTRAL_ADMIN, Role.CENTRAL_AUDITOR, Role.SUB_AUDITOR)
export class ForeignStudentsController {
  constructor(private readonly service: ForeignStudentsService) {}

  @Patch('status')
  @ApiOperation({ summary: 'Marquer / démarquer des étudiants comme étrangers (recalcule leurs dossiers)' })
  setStatus(@Body() dto: SetForeignStatusDto, @CurrentUser() user: any) {
    return this.service.setForeignStatus(dto.studentIds, dto.isForeign, user.id, user.role);
  }

  @Get('document-types')
  @ApiOperation({ summary: 'Documents obligatoires spécifiques aux étudiants étrangers' })
  listDocumentTypes() {
    return this.service.listForeignDocumentTypes();
  }

  @Post('document-types')
  @ApiOperation({ summary: 'Ajouter un document obligatoire pour les étudiants étrangers' })
  createDocumentType(@Body() dto: CreateForeignDocumentTypeDto, @CurrentUser() user: any) {
    return this.service.createForeignDocumentType(dto, user.id);
  }

  @Patch('document-types/:id')
  @ApiOperation({ summary: 'Modifier un document spécifique aux étudiants étrangers' })
  updateDocumentType(
    @Param('id') id: string,
    @Body() dto: UpdateForeignDocumentTypeDto,
    @CurrentUser() user: any,
  ) {
    return this.service.updateForeignDocumentType(parseId(id), dto, user.id);
  }

  @Delete('document-types/:id')
  @ApiOperation({ summary: 'Supprimer un document spécifique aux étudiants étrangers' })
  deleteDocumentType(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.deleteForeignDocumentType(parseId(id), user.id);
  }
}
