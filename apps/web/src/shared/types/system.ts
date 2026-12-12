export interface MaintenanceQueuesResponseDto {
  timestamp: string;
  queues: Array<{
    name: string;
    counts: {
      waiting?: number;
      active?: number;
      completed?: number;
      failed?: number;
      delayed?: number;
    };
  }>;
}

export interface HealthDetailsResponseDto {
  status: string;
  uptimeSeconds: number;
  checks: {
    database: { status: string; latencyMs: number };
    redis: { status: string; latencyMs: number };
    storage: { status: string; path: string };
  };
}
