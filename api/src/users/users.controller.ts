import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthService } from '../auth/auth.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { UpdateHotkeysDto } from './dto/update-hotkeys.dto.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';

@ApiTags('users')
@Controller('users')
export class UsersController {
  constructor(private readonly authService: AuthService) {}

  /**
   * PATCH /api/users/profile/hotkeys
   * Updates Focus Mode keyboard shortcuts for the authenticated auditor/user.
   */
  @Patch('profile/hotkeys')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Mettre a jour les raccourcis clavier du mode focus' })
  async updateHotkeys(
    @CurrentUser() user: any,
    @Body() dto: UpdateHotkeysDto,
  ) {
    return this.authService.updateHotkeys(user.id, dto);
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lister tous les utilisateurs de la plateforme' })
  async findAll() {
    return this.authService.findAllUsers();
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Créer un nouvel utilisateur' })
  async create(@Body() dto: CreateUserDto) {
    return this.authService.createUser(dto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Modifier les informations d’un compte utilisateur' })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
  ) {
    return this.authService.updateUser(parseInt(id, 10), dto);
  }

  /**
   * PATCH /api/users/:id/toggle-status
   * Activates or deactivates a user account.
   * Governance Constraint: System must maintain at least one active Central Auditor (CENTRAL_AUDITOR).
   */
  @Patch(':id/toggle-status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Activer ou désactiver un compte utilisateur' })
  async toggleStatus(@Param('id') id: string) {
    return this.authService.toggleUserStatus(parseInt(id, 10));
  }

  /**
   * DELETE /api/users/:id
   * Safely deletes an unused user account with 0 activity records.
   * Strictly blocked with HTTP 409 Conflict if linked to any audits, documents, or transfers.
   */
  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Supprimer un compte utilisateur (Safe Delete)' })
  @ApiResponse({ status: 200, description: 'Compte utilisateur vierge supprimé avec succès.' })
  @ApiResponse({ status: 409, description: 'Suppression bloquée : compte lié à des documents ou audits existants.' })
  async delete(@Param('id') id: string, @CurrentUser() user: any) {
    return this.authService.deleteUser(parseInt(id, 10), user?.id);
  }

  /**
   * GET /api/users/:id/audit-logs
   * Retrieves immutable audit logs and activity metrics for a specific user.
   * Restricted strictly to CENTRAL_ADMIN.
   */
  @Get(':id/audit-logs')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Consulter le journal d audit et d activite d un utilisateur' })
  async getUserAuditLogs(
    @Param('id') id: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.authService.getUserAuditLogs(
      parseInt(id, 10),
      page ? parseInt(page, 10) : 1,
      limit ? parseInt(limit, 10) : 50,
      startDate,
      endDate,
    );
  }
}
