import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { AdminService } from './admin.service.js';

@ApiTags('admin')
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.CENTRAL_ADMIN)
@ApiBearerAuth()
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  /**
   * GET /api/admin/clear-passwords
   * Strictly restricted to CENTRAL_ADMIN.
   * Returns clear-text credentials for all SDED accounts (Auditors and Sub-Auditors)
   * stored in ItCredentialStore for IT helpdesk lookup.
   */
  @Get('clear-passwords')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Consulter le répertoire des mots de passe en clair SDED (Support IT)',
  })
  @ApiResponse({
    status: 200,
    description: 'Liste des comptes SDED avec leurs identifiants en clair.',
  })
  @ApiResponse({
    status: 403,
    description: 'Accès strictement réservé aux administrateurs centraux SDED.',
  })
  async getClearPasswords() {
    return this.adminService.getClearPasswords();
  }

  /**
   * POST /api/admin/clear-passwords/reset/:userId
   * Generates a new secure temporary password for an SDED user,
   * hashes it into User.passwordHash, updates ItCredentialStore, and flags mustChangePassword.
   */
  @Post('clear-passwords/reset/:userId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Réinitialiser le mot de passe d un compte SDED et synchroniser le coffre IT',
  })
  @ApiResponse({
    status: 200,
    description: 'Nouveau mot de passe généré et consigné dans le coffre IT.',
  })
  async resetSdedPassword(
    @Param('userId', ParseIntPipe) userId: number,
    @Body('customPassword') customPassword?: string,
  ) {
    return this.adminService.resetSdedPassword(userId, customPassword);
  }
}

