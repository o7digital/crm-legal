import { Transform } from 'class-transformer';
import { IsBoolean, IsDateString, IsEnum, IsIn, IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';

function trimString(value: unknown): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

function optionalNumber(value: unknown): number | undefined {
  if (value === null || value === undefined) return undefined;
  if (typeof value === 'number') return value;
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const n = Number(trimmed);
  return n;
}

function optionalUpperCurrency(value: unknown): string | undefined {
  if (value === null || value === undefined) return undefined;
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.toUpperCase();
}

function optionalBoolean(value: unknown): boolean | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['true', '1', 'yes', 'oui', 'y'].includes(normalized)) return true;
    if (['false', '0', 'no', 'non', 'n'].includes(normalized)) return false;
  }
  return undefined;
}

export enum TaskStatusEnum {
  PENDING = 'PENDING',
  IN_PROGRESS = 'IN_PROGRESS',
  DONE = 'DONE',
}

export class CreateTaskDto {
  @IsString()
  @IsNotEmpty()
  @Transform(({ value }) => trimString(value))
  title: string;

  @IsEnum(TaskStatusEnum)
  @IsOptional()
  status?: TaskStatusEnum;

  @IsDateString()
  @IsOptional()
  @Transform(({ value }) => trimString(value))
  dueDate?: string;

  @IsOptional()
  @IsString()
  @Transform(({ value }) => trimString(value))
  deadlineType?: string;

  @IsOptional()
  @IsString()
  @Transform(({ value }) => trimString(value))
  priority?: string;

  @IsOptional()
  @IsString()
  @Transform(({ value }) => trimString(value))
  responsibleLawyer?: string;

  @IsOptional()
  @IsString()
  @Transform(({ value }) => trimString(value))
  matterLabel?: string;

  @IsOptional()
  @Transform(({ value }) => optionalBoolean(value))
  @IsBoolean()
  calendarSyncEnabled?: boolean;

  @IsOptional()
  @Transform(({ value }) => optionalNumber(value))
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  timeSpentHours?: number;

  @IsOptional()
  @Transform(({ value }) => optionalNumber(value))
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  amount?: number;

  @IsOptional()
  @Transform(({ value }) => optionalUpperCurrency(value))
  @IsIn(['USD', 'EUR', 'MXN', 'CAD'])
  currency?: string;

  @IsString()
  @IsNotEmpty()
  @Transform(({ value }) => trimString(value))
  clientId: string;
}
