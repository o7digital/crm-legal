import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateStageDto } from './dto/create-stage.dto';
import { UpdateStageDto } from './dto/update-stage.dto';
import { ReorderStagesDto } from './dto/reorder-stages.dto';
import { RequestUser } from '../common/user.decorator';

@Injectable()
export class StagesService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreateStageDto, user: RequestUser) {
    const pipeline = await this.prisma.pipeline.findFirst({
      where: { id: dto.pipelineId, tenantId: user.tenantId },
    });
    if (!pipeline) throw new NotFoundException('Pipeline not found');

    let position = dto.position;
    if (position === undefined || position === null) {
      const max = await this.prisma.stage.aggregate({
        where: { pipelineId: dto.pipelineId, tenantId: user.tenantId },
        _max: { position: true },
      });
      position = (max._max.position ?? 0) + 1;
    }

    return this.prisma.stage.create({
      data: {
        name: dto.name,
        position,
        probability: dto.probability ?? 0,
        status: dto.status ?? 'OPEN',
        tenantId: user.tenantId,
        pipelineId: dto.pipelineId,
      },
    });
  }

  async findAll(pipelineId: string | undefined, user: RequestUser) {
    if (pipelineId) {
      await this.ensureCanonicalLegalStage(pipelineId, user);
    }
    return this.prisma.stage.findMany({
      where: {
        tenantId: user.tenantId,
        ...(pipelineId ? { pipelineId } : {}),
      },
      orderBy: { position: 'asc' },
    });
  }

  async findOne(id: string, user: RequestUser) {
    const stage = await this.prisma.stage.findFirst({
      where: { id, tenantId: user.tenantId },
      include: {
        pipeline: { select: { id: true, name: true, isDefault: true } },
      },
    });
    if (!stage) throw new NotFoundException('Stage not found');
    return stage;
  }

  async update(id: string, dto: UpdateStageDto, user: RequestUser) {
    await this.ensureBelongs(id, user);
    return this.prisma.stage.update({
      where: { id },
      data: dto,
    });
  }

  async reorder(dto: ReorderStagesDto, user: RequestUser) {
    const ids = dto.items.map((item) => item.id);
    const stages = await this.prisma.stage.findMany({
      where: { id: { in: ids }, tenantId: user.tenantId },
      select: { id: true },
    });
    if (stages.length !== ids.length) {
      throw new NotFoundException('One or more stages not found');
    }

    await this.prisma.$transaction(
      dto.items.map((item) =>
        this.prisma.stage.update({
          where: { id: item.id },
          data: { position: item.position },
        }),
      ),
    );

    return { ok: true };
  }

  async remove(id: string, user: RequestUser) {
    await this.ensureBelongs(id, user);
    const deals = await this.prisma.deal.count({ where: { stageId: id, tenantId: user.tenantId } });
    if (deals > 0) {
      throw new BadRequestException('Stage has deals. Move deals before deleting.');
    }
    return this.prisma.stage.delete({ where: { id } });
  }

  private async ensureBelongs(id: string, user: RequestUser) {
    const exists = await this.prisma.stage.findFirst({ where: { id, tenantId: user.tenantId } });
    if (!exists) throw new NotFoundException('Stage not found');
  }

  // Safety net for tenants where the legal demo pipelines were renamed without a fresh bootstrap.
  private async ensureCanonicalLegalStage(pipelineId: string, user: RequestUser) {
    const pipeline = await this.prisma.pipeline.findFirst({
      where: { id: pipelineId, tenantId: user.tenantId },
      select: { id: true, name: true },
    });
    if (!pipeline) return;

    if (pipeline.name === 'New Sales') {
      await this.ensureStageBeforeWon({
        pipelineId,
        tenantId: user.tenantId,
        anchorStageName: 'Verbal yes',
        stageName: 'Contract',
        wonStageName: 'Won',
        probability: 0.95,
      });
      return;
    }

    if (pipeline.name === 'Intake') {
      await this.ensureStageBeforeWon({
        pipelineId,
        tenantId: user.tenantId,
        anchorStageName: 'Signe',
        stageName: 'Convention d honoraires',
        wonStageName: 'Dossier ouvert',
        probability: 0.7,
      });
    }
  }

  private async ensureStageBeforeWon(input: {
    pipelineId: string;
    tenantId: string;
    anchorStageName: string;
    stageName: string;
    wonStageName: string;
    probability: number;
  }) {
    const stages = await this.prisma.stage.findMany({
      where: { tenantId: input.tenantId, pipelineId: input.pipelineId },
      select: { id: true, name: true, position: true, status: true, probability: true },
      orderBy: { position: 'asc' },
    });
    if (stages.length === 0) return;

    const byName = new Map(stages.map((s) => [s.name, s]));
    const anchorStage = byName.get(input.anchorStageName);
    const wonStage = byName.get(input.wonStageName);
    const targetStage = byName.get(input.stageName);
    if (!anchorStage || !wonStage) return;

    if (!targetStage) {
      await this.prisma.stage.updateMany({
        where: {
          tenantId: input.tenantId,
          pipelineId: input.pipelineId,
          position: { gte: wonStage.position },
        },
        data: { position: { increment: 1 } },
      });
      await this.prisma.stage.create({
        data: {
          tenantId: input.tenantId,
          pipelineId: input.pipelineId,
          name: input.stageName,
          status: 'OPEN',
          probability: input.probability,
          position: wonStage.position,
        },
      });
      return;
    }

    const patch: Partial<{ status: 'OPEN' | 'WON' | 'LOST'; probability: number }> = {};
    if (targetStage.status !== 'OPEN') patch.status = 'OPEN';
    if (targetStage.probability !== input.probability) {
      patch.probability = input.probability;
    }
    if (Object.keys(patch).length > 0) {
      await this.prisma.stage.update({ where: { id: targetStage.id }, data: patch });
    }
  }
}
