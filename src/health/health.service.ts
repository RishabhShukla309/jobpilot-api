import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../database/prisma.service';
import { RedisService } from '../redis/redis.service';

export type HealthStatus = 'ok' | 'degraded' | 'down';

export interface DependencyHealth {
  status: 'ok' | 'down';
  latencyMs: number;
}

export interface HealthResponse {
  status: HealthStatus;
  timestamp: string;
  version: string;
  uptimeSeconds: number;
  checks: Record<string, DependencyHealth>;
}

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);
  private readonly startedAt = Date.now();

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
  ) {}

  async checkReadiness(): Promise<HealthResponse> {
    const results = await Promise.allSettled([
      this.checkDatabase(),
      this.checkRedis(),
    ]);

    const database = this.getSettledResult(results[0], 'database');
    const redis = this.getSettledResult(results[1], 'redis');
    const allHealthy = database.status === 'ok' && redis.status === 'ok';

    return {
      status: allHealthy ? 'ok' : 'down',
      timestamp: new Date().toISOString(),
      version: this.getVersion(),
      uptimeSeconds: this.getUptimeSeconds(),
      checks: {
        database,
        redis,
      },
    };
  }

  getLiveness(): HealthResponse {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      version: this.getVersion(),
      uptimeSeconds: this.getUptimeSeconds(),
      checks: {},
    };
  }

  private async checkDatabase(): Promise<DependencyHealth> {
    const startedAt = performance.now();

    try {
      await this.withTimeout(
        this.prisma.$queryRaw`SELECT 1`,
        'PostgreSQL health check timed out',
      );

      return {
        status: 'ok',
        latencyMs: this.roundLatency(startedAt),
      };
    } catch (error) {
      this.logger.error('PostgreSQL health check failed', error);

      return {
        status: 'down',
        latencyMs: this.roundLatency(startedAt),
      };
    }
  }

  private async checkRedis(): Promise<DependencyHealth> {
    const startedAt = performance.now();

    try {
      await this.withTimeout(
        this.redisService.getClient().ping(),
        'Redis health check timed out',
      );

      return {
        status: 'ok',
        latencyMs: this.roundLatency(startedAt),
      };
    } catch (error) {
      this.logger.error('Redis health check failed', error);

      return {
        status: 'down',
        latencyMs: this.roundLatency(startedAt),
      };
    }
  }

  private async withTimeout<T>(
    promise: Promise<T>,
    timeoutMessage: string,
  ): Promise<T> {
    const timeoutMs = this.configService.getOrThrow<number>(
      'health.checkTimeoutMs',
    );

    let timeoutHandle: NodeJS.Timeout | undefined;

    try {
      return await Promise.race([
        promise,
        new Promise<T>((_, reject) => {
          timeoutHandle = setTimeout(() => {
            reject(new Error(timeoutMessage));
          }, timeoutMs);
        }),
      ]);
    } finally {
      if (timeoutHandle) {
        clearTimeout(timeoutHandle);
      }
    }
  }

  private getSettledResult(
    result: PromiseSettledResult<DependencyHealth>,
    dependency: string,
  ): DependencyHealth {
    if (result.status === 'fulfilled') {
      return result.value;
    }

    this.logger.error(
      `${dependency} health check promise rejected`,
      result.reason,
    );

    return {
      status: 'down',
      latencyMs: this.configService.getOrThrow<number>('health.checkTimeoutMs'),
    };
  }

  private getVersion(): string {
    return this.configService.getOrThrow<string>('app.version');
  }

  private getUptimeSeconds(): number {
    return Math.floor((Date.now() - this.startedAt) / 1000);
  }

  private roundLatency(startedAt: number): number {
    return Math.round((performance.now() - startedAt) * 100) / 100;
  }
}
