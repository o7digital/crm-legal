import { ForbiddenException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RequestUser } from '../common/user.decorator';
import { buildLegalDemoSeed, LEGAL_PIPELINES, type LegalPipelineDefinition } from './legal-demo';

interface Meta {
  name?: string;
  tenantName?: string;
}

@Injectable()
export class BootstrapService {
  constructor(private prisma: PrismaService) {}

  async ensure(user: RequestUser, meta: Meta = {}) {
    if (!user.tenantId) return;
    await this.prisma.tenant.upsert({
      where: { id: user.tenantId },
      update: { name: meta.tenantName || undefined },
      create: { id: user.tenantId, name: meta.tenantName || 'Workspace' },
    });

    // Assign OWNER to the first user of a tenant. Future users default to MEMBER.
    const existingUser = await this.prisma.user.findFirst({
      where: { id: user.userId, tenantId: user.tenantId },
      select: { id: true, role: true },
    });

    if (!existingUser) {
      const seatLimit = await this.getSeatLimit(user.tenantId);
      if (seatLimit !== null) {
        const currentUsers = await this.prisma.user.count({ where: { tenantId: user.tenantId } });
        if (currentUsers >= seatLimit) {
          throw new ForbiddenException(
            `User limit reached (${seatLimit}). Increase subscription users before adding another member.`,
          );
        }
      }
    }

    const normalizedEmail = (user.email || '').trim().toLowerCase();
    let pendingInvite:
      | { id: string; role: 'OWNER' | 'ADMIN' | 'MEMBER' }
      | null = null;
    if (normalizedEmail) {
      try {
        pendingInvite = await this.prisma.userInvite.findFirst({
          where: {
            tenantId: user.tenantId,
            status: 'PENDING',
            OR: [
              ...(user.inviteToken ? [{ token: user.inviteToken }] : []),
              { email: { equals: normalizedEmail, mode: 'insensitive' } },
            ],
          },
          select: { id: true, role: true },
          orderBy: { createdAt: 'desc' },
        });
      } catch (err) {
        // Invites table may be missing until migrations are applied; keep bootstrap resilient.
        if (!(err instanceof Prisma.PrismaClientKnownRequestError) || (err.code !== 'P2021' && err.code !== 'P2022')) {
          throw err;
        }
      }
    }

    let role: 'OWNER' | 'ADMIN' | 'MEMBER' = 'MEMBER';
    if (!existingUser) {
      const count = await this.prisma.user.count({ where: { tenantId: user.tenantId } });
      if (count === 0) role = 'OWNER';
      else if (pendingInvite?.role) role = pendingInvite.role === 'OWNER' ? 'MEMBER' : pendingInvite.role;
    }

    await this.prisma.user.upsert({
      where: { id: user.userId },
      update: {
        email: user.email,
        name: meta.name || user.email || 'User',
        ...(pendingInvite && existingUser?.role !== 'OWNER'
          ? { role: pendingInvite.role === 'OWNER' ? 'ADMIN' : pendingInvite.role }
          : {}),
      },
      create: {
        id: user.userId,
        email: user.email,
        name: meta.name || user.email || 'User',
        password: '',
        role,
        tenantId: user.tenantId,
      },
    });

    if (pendingInvite) {
      try {
        await this.prisma.userInvite.update({
          where: { id: pendingInvite.id },
          data: {
            status: 'ACCEPTED',
            acceptedAt: new Date(),
            acceptedByUserId: user.userId,
          },
        });
      } catch (err) {
        if (!(err instanceof Prisma.PrismaClientKnownRequestError) || (err.code !== 'P2021' && err.code !== 'P2022')) {
          throw err;
        }
      }
    }

    // If this tenant has no OWNER (ex: legacy data before roles), promote the current user.
    const ownerCount = await this.prisma.user.count({ where: { tenantId: user.tenantId, role: 'OWNER' } });
    if (ownerCount === 0) {
      await this.prisma.user.update({ where: { id: user.userId }, data: { role: 'OWNER' } });
    }

    await this.ensureLegalTenantContext(user.tenantId);
    await this.ensureDefaultPipeline(user.tenantId);
    await this.ensureLegalDemoSeed(user);
  }

  private async ensureLegalTenantContext(tenantId: string) {
    try {
      const tenant = await this.prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { industry: true, crmMode: true, crmDisplayCurrency: true },
      });
      await this.prisma.tenant.update({
        where: { id: tenantId },
        data: {
          industry: tenant?.industry || 'LAW_FIRM',
          crmMode: tenant?.crmMode === 'B2C' ? 'B2C' : 'B2B',
          crmDisplayCurrency: tenant?.crmDisplayCurrency || 'EUR',
        },
      });
    } catch {
      // Keep bootstrap resilient if a tenant column is missing during migration rollout.
    }
  }

  private async ensureDefaultPipeline(tenantId: string) {
    let crmMode: 'B2B' | 'B2C' = 'B2B';
    try {
      const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { crmMode: true } });
      if (tenant?.crmMode === 'B2C') crmMode = 'B2C';
    } catch {
      crmMode = 'B2B';
    }

    const ensured = new Map<string, { id: string; name: string }>();
    for (const definition of LEGAL_PIPELINES) {
      const pipeline = await this.ensurePipelineDefinition(tenantId, definition);
      ensured.set(definition.name, { id: pipeline.id, name: pipeline.name });
    }

    const desired = crmMode === 'B2C' ? ensured.get('B2C') : ensured.get('Intake');
    if (desired) {
      await this.prisma.pipeline.updateMany({ where: { tenantId }, data: { isDefault: false } });
      await this.prisma.pipeline.update({ where: { id: desired.id }, data: { isDefault: true } });
    }
  }

  private async ensurePipelineDefinition(tenantId: string, definition: LegalPipelineDefinition) {
    const existing = await this.prisma.pipeline.findFirst({
      where: { tenantId, name: { in: definition.aliases } },
      orderBy: { createdAt: 'asc' },
      select: { id: true, name: true },
    });

    const pipeline = existing
      ? await this.prisma.pipeline.update({
          where: { id: existing.id },
          data: { name: definition.name, isDefault: false },
          select: { id: true, name: true },
        })
      : await this.prisma.pipeline.create({
          data: {
            tenantId,
            name: definition.name,
            isDefault: false,
          },
          select: { id: true, name: true },
        });

    const dealCount = await this.prisma.deal.count({
      where: { tenantId, pipelineId: pipeline.id },
    });
    const stageCount = await this.prisma.stage.count({
      where: { tenantId, pipelineId: pipeline.id },
    });

    if (dealCount === 0) {
      if (stageCount > 0) {
        await this.prisma.stage.deleteMany({ where: { tenantId, pipelineId: pipeline.id } });
      }
      await this.prisma.stage.createMany({
        data: definition.stages.map((stage) => ({
          tenantId,
          pipelineId: pipeline.id,
          name: stage.name,
          position: stage.position,
          probability: stage.probability,
          status: stage.status,
        })),
      });
      return pipeline;
    }

    if (stageCount === 0) {
      await this.prisma.stage.createMany({
        data: definition.stages.map((stage) => ({
          tenantId,
          pipelineId: pipeline.id,
          name: stage.name,
          position: stage.position,
          probability: stage.probability,
          status: stage.status,
        })),
      });
    }

    return pipeline;
  }

  private async ensureLegalDemoSeed(user: RequestUser) {
    const tenantId = user.tenantId;
    const [clientCount, dealCount, taskCount, invoiceCount, productCount] = await Promise.all([
      this.prisma.client.count({ where: { tenantId } }),
      this.prisma.deal.count({ where: { tenantId } }),
      this.prisma.task.count({ where: { tenantId } }),
      this.prisma.invoice.count({ where: { tenantId } }),
      this.prisma.product.count({ where: { tenantId } }),
    ]);

    const seed = buildLegalDemoSeed();

    if (productCount === 0) {
      await this.prisma.product.createMany({
        data: seed.products.map((product) => ({
          tenantId,
          name: product.name,
          description: product.description,
          price: product.price,
          currency: product.currency,
          isActive: true,
        })),
      });
    }

    if (clientCount > 0 || dealCount > 0 || taskCount > 0 || invoiceCount > 0) {
      return;
    }

    const clientsByKey = new Map<string, { id: string }>();
    for (const client of seed.clients) {
      const created = await this.prisma.client.create({
        data: {
          tenantId,
          firstName: client.firstName,
          name: client.name,
          function: client.function,
          responsibleLawyer: client.responsibleLawyer,
          companySector: client.companySector,
          source: client.source,
          gdprConsent: client.gdprConsent,
          email: client.email,
          phone: client.phone,
          company: client.company,
          address: client.address,
          taxId: client.taxId,
          notes: client.notes,
        },
        select: { id: true },
      });
      clientsByKey.set(client.key, created);
    }

    const pipelines = await this.prisma.pipeline.findMany({
      where: { tenantId },
      include: {
        stages: {
          orderBy: { position: 'asc' },
        },
      },
    });
    const intake = pipelines.find((pipeline) => pipeline.name === 'Intake');
    const progression = pipelines.find((pipeline) => pipeline.name === 'Progression du dossier');
    if (!intake || !progression) return;

    const intakeStages = new Map(intake.stages.map((stage) => [stage.name, stage]));
    const progressionStages = new Map(progression.stages.map((stage) => [stage.name, stage]));

    for (const deal of seed.intakeDeals) {
      const stage = intakeStages.get(deal.stageName) || intake.stages[0];
      const client = clientsByKey.get(deal.clientKey);
      if (!stage || !client) continue;
      await this.prisma.deal.create({
        data: {
          tenantId,
          pipelineId: intake.id,
          stageId: stage.id,
          ownerId: user.userId,
          clientId: client.id,
          title: deal.title,
          matterReference: deal.matterReference,
          matterType: deal.matterType,
          jurisdiction: deal.jurisdiction,
          responsibleLawyer: deal.responsibleLawyer,
          riskLevel: deal.riskLevel,
          aiStatus: deal.aiStatus,
          value: deal.value,
          currency: deal.currency,
          expectedCloseDate: deal.expectedCloseDate,
        },
      });
    }

    for (const deal of seed.progressionDeals) {
      const stage = progressionStages.get(deal.stageName) || progression.stages[0];
      const client = clientsByKey.get(deal.clientKey);
      if (!stage || !client) continue;
      await this.prisma.deal.create({
        data: {
          tenantId,
          pipelineId: progression.id,
          stageId: stage.id,
          ownerId: user.userId,
          clientId: client.id,
          title: deal.title,
          matterReference: deal.matterReference,
          matterType: deal.matterType,
          jurisdiction: deal.jurisdiction,
          responsibleLawyer: deal.responsibleLawyer,
          riskLevel: deal.riskLevel,
          aiStatus: deal.aiStatus,
          value: deal.value,
          currency: deal.currency,
          expectedCloseDate: deal.expectedCloseDate,
        },
      });
    }

    for (const task of seed.tasks) {
      const client = clientsByKey.get(task.clientKey);
      if (!client) continue;
      await this.prisma.task.create({
        data: {
          tenantId,
          clientId: client.id,
          title: task.title,
          status: task.status as 'PENDING' | 'IN_PROGRESS' | 'DONE',
          deadlineType: task.deadlineType,
          priority: task.priority,
          responsibleLawyer: task.responsibleLawyer,
          matterLabel: task.matterLabel,
          calendarSyncEnabled: task.calendarSyncEnabled,
          dueDate: task.dueDate,
          amount: task.amount,
          currency: task.currency,
          timeSpentHours: task.timeSpentHours,
        },
      });
    }

    for (const invoice of seed.invoices) {
      const client = clientsByKey.get(invoice.clientKey);
      if (!client) continue;
      await this.prisma.invoice.create({
        data: {
          tenantId,
          clientId: client.id,
          matterLabel: invoice.matterLabel,
          responsibleLawyer: invoice.responsibleLawyer,
          amount: invoice.amount,
          currency: invoice.currency,
          status: 'READY',
          filePath: `demo/${invoice.idHint}.pdf`,
          issuedDate: invoice.issuedDate,
          dueDate: invoice.dueDate,
          createdAt: invoice.createdAt,
          extractedRaw: {
            demoStatus: invoice.demoStatus,
            invoiceId: invoice.idHint,
          },
        },
      });
    }
  }

  private async getSeatLimit(tenantId: string): Promise<number | null> {
    try {
      const subscription = await this.prisma.subscription.findFirst({
        where: { customerTenantId: tenantId, status: 'ACTIVE' },
        orderBy: { createdAt: 'desc' },
        select: { seats: true },
      });
      if (!subscription) return null;
      return Math.max(1, subscription.seats || 1);
    } catch (err) {
      if (!(err instanceof Prisma.PrismaClientKnownRequestError) || (err.code !== 'P2021' && err.code !== 'P2022')) {
        throw err;
      }
      return null;
    }
  }

}
