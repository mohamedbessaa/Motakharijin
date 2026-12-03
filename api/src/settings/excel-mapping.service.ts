import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { UpdateExcelMappingDto } from './dto/update-excel-mapping.dto.js';

@Injectable()
export class ExcelMappingService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    return this.prisma.excelColumnMapping.findMany({
      orderBy: { id: 'asc' },
    });
  }

  async findOne(id: number) {
    const mapping = await this.prisma.excelColumnMapping.findUnique({
      where: { id },
    });
    if (!mapping) {
      throw new NotFoundException(`Mapping de colonne Excel avec ID ${id} introuvable.`);
    }
    return mapping;
  }

  async update(id: number, dto: UpdateExcelMappingDto) {
    await this.findOne(id);

    if (dto.excelHeader !== undefined && !dto.excelHeader.trim()) {
      throw new BadRequestException("L'en-tête Excel ne peut pas être vide.");
    }

    return this.prisma.excelColumnMapping.update({
      where: { id },
      data: {
        ...(dto.excelHeader !== undefined && { excelHeader: dto.excelHeader.trim() }),
        ...(dto.isRequired !== undefined && { isRequired: dto.isRequired }),
        ...(dto.labelFr !== undefined && { labelFr: dto.labelFr.trim() }),
        ...(dto.labelAr !== undefined && { labelAr: dto.labelAr.trim() }),
      },
    });
  }
}
