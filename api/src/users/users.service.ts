import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Updates a user's lastActiveAt presence timestamp to the current time.
   */
  async updateLastActive(userId: number): Promise<{ success: boolean; lastActiveAt: Date }> {
    const lastActiveAt = new Date();
    await this.prisma.user.update({
      where: { id: userId },
      data: { lastActiveAt },
    });
    return { success: true, lastActiveAt };
  }
}

