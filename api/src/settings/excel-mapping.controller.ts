import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { ExcelMappingService } from './excel-mapping.service.js';
import { UpdateExcelMappingDto } from './dto/update-excel-mapping.dto.js';

@ApiTags('settings')
@Controller('settings/excel-mapping')
export class ExcelMappingController {
  constructor(private readonly mappingService: ExcelMappingService) {}

  /**
   * GET /api/settings/excel-mapping
   * Fetches all active Excel column mappings.
   */
  @Get()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lister les configurations de mappage de colonnes Excel' })
  @ApiResponse({ status: 200, description: 'Liste des mappages récupérée avec succès.' })
  async findAll() {
    return this.mappingService.findAll();
  }

  /**
   * PATCH /api/settings/excel-mapping/:id
   * Allows Central Admin to update the expected excelHeader or isRequired flag.
   */
  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Mettre à jour l'en-tête Excel ou le statut obligatoire d'une colonne" })
  @ApiResponse({ status: 200, description: 'Mappage mis à jour avec succès.' })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateExcelMappingDto,
  ) {
    return this.mappingService.update(id, dto);
  }
}
